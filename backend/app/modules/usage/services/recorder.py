"""Best-effort AI usage recording.

The recorder must never break an AI request. Every failure is logged and
swallowed. Events are written with a deterministic key so retries and provider
failover cannot double-count.
"""

from __future__ import annotations

import hashlib
import logging
import uuid
from dataclasses import dataclass, field
from decimal import Decimal
from functools import lru_cache
from typing import Any

from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.db.session import get_worker_session
from app.modules.usage.models.usage import AIUsageEvent
from app.modules.usage.services.pricing import (
    PRICE_SOURCE_LITELLM,
    PRICE_SOURCE_LOCAL,
    PRICE_SOURCE_OVERRIDE,
    PRICE_SOURCE_UNKNOWN,
    calculate_cost,
    litellm_cost,
    resolve_price,
)

logger = logging.getLogger(__name__)


@dataclass
class UsageContext:
    """Attribution metadata for one AI call."""

    service: str
    operation: str
    workspace_id: uuid.UUID | None = None
    user_id: str | None = None
    repository_id: uuid.UUID | None = None
    requirement_id: uuid.UUID | None = None
    source_type: str | None = None
    source_id: str | None = None
    batch_index: int | None = None
    # Stable identifier for agent calls so a LangGraph retry is deduplicated.
    call_id: str | None = None
    # Optional caller session. When provided, the event commits with the caller.
    session: AsyncSession | None = None
    meta: dict[str, Any] = field(default_factory=dict)


def _read(value: Any, key: str) -> Any:
    if value is None:
        return None
    if isinstance(value, dict):
        return value.get(key)
    return getattr(value, key, None)


def extract_token_usage(raw_response: Any) -> tuple[int, int, int, int]:
    """Extract ``(prompt, completion, cached, total)`` from a provider response."""
    usage = _read(raw_response, "usage")
    if usage is None:
        return 0, 0, 0, 0

    prompt = _read(usage, "prompt_tokens") or _read(usage, "input_tokens") or 0
    completion = (
        _read(usage, "completion_tokens")
        or _read(usage, "output_tokens")
        or 0
    )
    total = _read(usage, "total_tokens") or _read(usage, "total_token_count") or 0

    cached = 0
    for details_key in ("prompt_tokens_details", "input_tokens_details"):
        details = _read(usage, details_key)
        if details is not None:
            cached = _read(details, "cached_tokens") or 0
            if cached:
                break
    if not cached:
        cached = (
            _read(usage, "cache_read_input_tokens")
            or _read(usage, "cached_content_token_count")
            or 0
        )

    try:
        prompt_i = int(prompt or 0)
        completion_i = int(completion or 0)
        cached_i = int(cached or 0)
        total_i = int(total or (prompt_i + completion_i))
    except (TypeError, ValueError):
        return 0, 0, 0, 0
    return prompt_i, completion_i, cached_i, total_i


@lru_cache(maxsize=1)
def _token_encoder():
    try:
        import tiktoken

        return tiktoken.get_encoding("cl100k_base")
    except Exception as exc:
        logger.warning("tiktoken encoder unavailable (%s); falling back to character estimate.", type(exc).__name__)
        return None


def estimate_tokens(texts: str | list[str]) -> int:
    """Estimate tokens for providers that do not return usage.

    The result is always marked ``estimated=True`` by the caller. This is a
    best-effort fallback, not a replacement for provider-reported usage.
    """
    if isinstance(texts, str):
        values = [texts]
    else:
        values = [text for text in texts if text]
    if not values:
        return 0
    encoder = _token_encoder()
    if encoder is None:
        return max(1, sum(len(text) for text in values) // 4)
    try:
        return sum(len(encoder.encode(text, disallowed_special=())) for text in values)
    except Exception:
        return max(1, sum(len(text) for text in values) // 4)


def _build_event_key(
    context: UsageContext,
    *,
    provider: str,
    model: str,
    attempt: int,
    batch_index: int | None,
    request_hash: str | None,
) -> str:
    stable_id = context.call_id or request_hash or uuid.uuid4().hex
    payload = "|".join(
        str(part)
        for part in (
            context.service,
            context.operation,
            context.source_type,
            context.source_id,
            provider,
            model,
            attempt,
            batch_index,
            stable_id,
        )
    )
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


async def record_usage(
    context: UsageContext,
    *,
    provider: str,
    model: str,
    prompt_tokens: int | None = None,
    completion_tokens: int | None = None,
    cached_tokens: int = 0,
    total_tokens: int | None = None,
    latency_ms: int | None = None,
    attempt: int = 1,
    status: str = "success",
    request_hash: str | None = None,
    estimated: bool = False,
    error: str | None = None,
    session: AsyncSession | None = None,
    raw_response: Any = None,
    call_type: str = "completion",
    batch_index: int | None = None,
    prompt_text: str | list[str] | None = None,
    completion_text: str | list[str] | None = None,
) -> None:
    """Persist one provider attempt. Never raises."""
    if not settings.ai_usage_tracking_enabled:
        return

    try:
        if prompt_tokens is None or completion_tokens is None:
            extracted_prompt, extracted_completion, extracted_cached, extracted_total = (
                extract_token_usage(raw_response)
            )
            if prompt_tokens is None:
                prompt_tokens = extracted_prompt
            if completion_tokens is None:
                completion_tokens = extracted_completion
            if not cached_tokens:
                cached_tokens = extracted_cached
            if total_tokens is None:
                total_tokens = extracted_total

        prompt_i = max(int(prompt_tokens or 0), 0)
        completion_i = max(int(completion_tokens or 0), 0)
        cached_i = max(int(cached_tokens or 0), 0)
        total_i = max(int(total_tokens or (prompt_i + completion_i)), 0)

        # Providers occasionally omit usage entirely. Fall back to a tokenizer
        # estimate, always marked as estimated so it is never mistaken for
        # provider-reported billing data.
        estimated_tokens = False
        if prompt_i <= 0 and prompt_text:
            prompt_i = estimate_tokens(prompt_text)
            estimated_tokens = True
        if completion_i <= 0 and completion_text:
            completion_i = estimate_tokens(completion_text)
            estimated_tokens = True
        if estimated_tokens:
            estimated = True
            total_i = prompt_i + completion_i

        quote = resolve_price(provider, model)
        pricing_source = quote.source
        input_cost = Decimal(0)
        output_cost = Decimal(0)
        total_cost = Decimal(0)

        if status == "cache_hit":
            pricing_source = quote.source
        elif quote.source == PRICE_SOURCE_UNKNOWN:
            pricing_source = PRICE_SOURCE_UNKNOWN
        elif quote.source == PRICE_SOURCE_LOCAL:
            pricing_source = PRICE_SOURCE_LOCAL
        elif quote.source == PRICE_SOURCE_OVERRIDE:
            input_cost, output_cost, total_cost = calculate_cost(
                quote, prompt_i, completion_i
            )
            pricing_source = PRICE_SOURCE_OVERRIDE
        else:
            usage_object = _read(raw_response, "usage")
            computed = litellm_cost(
                model,
                prompt_i,
                completion_i,
                usage_object=usage_object,
                call_type=call_type,
            )
            if computed is not None:
                input_cost, output_cost, total_cost = computed
                pricing_source = PRICE_SOURCE_LITELLM
            else:
                input_cost, output_cost, total_cost = calculate_cost(
                    quote, prompt_i, completion_i
                )
                pricing_source = PRICE_SOURCE_LITELLM

        meta = dict(context.meta)
        if error:
            meta["error"] = error
        if call_type:
            meta["call_type"] = call_type
        if cached_i:
            meta["cached_tokens"] = cached_i
        if estimated_tokens:
            meta["estimate_method"] = "tiktoken"

        event_key = _build_event_key(
            context,
            provider=provider,
            model=model,
            attempt=attempt,
            batch_index=batch_index,
            request_hash=request_hash,
        )

        values = {
            "workspace_id": context.workspace_id,
            "user_id": context.user_id,
            "repository_id": context.repository_id,
            "requirement_id": context.requirement_id,
            "service": context.service,
            "operation": context.operation,
            "provider": provider,
            "model": model,
            "source_type": context.source_type,
            "source_id": context.source_id,
            "attempt": attempt,
            "batch_index": batch_index,
            "status": status,
            "prompt_tokens": prompt_i,
            "completion_tokens": completion_i,
            "cached_tokens": cached_i,
            "total_tokens": total_i,
            "input_cost": input_cost,
            "output_cost": output_cost,
            "total_cost": total_cost,
            "currency": quote.currency,
            "input_price_per_1m": quote.input_per_1m,
            "output_price_per_1m": quote.output_per_1m,
            "pricing_source": pricing_source,
            "estimated": bool(estimated),
            "latency_ms": latency_ms,
            "request_hash": request_hash,
            "event_key": event_key,
            "meta": meta,
        }

        statement = (
            pg_insert(AIUsageEvent)
            .values(**values)
            .on_conflict_do_nothing(index_elements=["event_key"])
        )

        target_session = session or context.session
        if target_session is not None:
            await target_session.execute(statement)
            await target_session.flush()
            return

        async with get_worker_session() as own_session:
            await own_session.execute(statement)
            await own_session.commit()
    except Exception as exc:
        logger.warning(
            "Failed to record AI usage for service=%s provider=%s model=%s (%s).",
            context.service,
            provider,
            model,
            type(exc).__name__,
        )
