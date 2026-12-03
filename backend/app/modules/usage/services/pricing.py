"""Model price resolution and cost calculation for AI usage tracking.

Pricing order:
1. Explicit ``AI_PRICE_OVERRIDES`` entries for custom or negotiated models.
2. LiteLLM's built-in model cost map.
3. Unknown — never invent a price.
"""

from __future__ import annotations

import json
import logging
from dataclasses import dataclass
from decimal import Decimal, ROUND_HALF_UP
from functools import lru_cache
from typing import Any

import litellm

from app.core.config import settings

logger = logging.getLogger(__name__)

USD = "USD"
PRICE_SOURCE_OVERRIDE = "override"
PRICE_SOURCE_LITELLM = "litellm"
PRICE_SOURCE_LOCAL = "local"
PRICE_SOURCE_UNKNOWN = "unknown"

_MICRO = Decimal("0.00000001")


@dataclass(frozen=True)
class PriceQuote:
    input_per_1m: Decimal | None
    output_per_1m: Decimal | None
    source: str
    currency: str = USD


def _as_decimal(value: Any) -> Decimal | None:
    if value is None or value == "":
        return None
    try:
        return Decimal(str(value))
    except Exception:
        return None


def _quantize(value: Decimal) -> Decimal:
    return value.quantize(_MICRO, rounding=ROUND_HALF_UP)


@lru_cache(maxsize=1)
def _price_overrides() -> dict[str, dict[str, Decimal]]:
    raw = (settings.ai_price_overrides or "").strip()
    if not raw:
        return {}
    try:
        parsed = json.loads(raw)
    except Exception as exc:
        logger.warning("AI_PRICE_OVERRIDES is not valid JSON (%s); ignoring overrides.", type(exc).__name__)
        return {}
    if not isinstance(parsed, dict):
        logger.warning("AI_PRICE_OVERRIDES must be a JSON object; ignoring overrides.")
        return {}

    normalized: dict[str, dict[str, Decimal]] = {}
    for key, value in parsed.items():
        if not isinstance(value, dict):
            continue
        input_price = _as_decimal(
            value.get("input_per_1m", value.get("input"))
        )
        output_price = _as_decimal(
            value.get("output_per_1m", value.get("output"))
        )
        if input_price is None and output_price is None:
            continue
        normalized[str(key).strip().lower()] = {
            "input_per_1m": input_price if input_price is not None else Decimal(0),
            "output_per_1m": output_price if output_price is not None else Decimal(0),
        }
    return normalized


def _model_candidates(provider: str, model: str) -> list[str]:
    provider = (provider or "").strip().lower()
    model = (model or "").strip()
    candidates: list[str] = []

    def add(value: str) -> None:
        value = value.strip()
        if value and value not in candidates:
            candidates.append(value)

    add(model)
    if provider and not model.lower().startswith(f"{provider}/"):
        add(f"{provider}/{model}")
    if "/" in model:
        add(model.split("/", 1)[1])
    return candidates


def _lookup_override(provider: str, model: str) -> dict[str, Decimal] | None:
    overrides = _price_overrides()
    if not overrides:
        return None
    for candidate in _model_candidates(provider, model):
        entry = overrides.get(candidate.lower())
        if entry:
            return entry
    return None


def _lookup_litellm(provider: str, model: str) -> dict[str, Any] | None:
    model_cost = getattr(litellm, "model_cost", {}) or {}
    for candidate in _model_candidates(provider, model):
        entry = model_cost.get(candidate)
        if isinstance(entry, dict):
            return entry
    # LiteLLM keys are case-sensitive; do a final case-insensitive scan for
    # unusual provider aliases without paying the cost on every call.
    lowered = {key.lower(): key for key in model_cost}
    for candidate in _model_candidates(provider, model):
        actual = lowered.get(candidate.lower())
        if actual:
            entry = model_cost.get(actual)
            if isinstance(entry, dict):
                return entry
    return None


def resolve_price(provider: str, model: str) -> PriceQuote:
    """Resolve the price for a provider/model pair without ever guessing."""
    provider = (provider or "").strip().lower()
    model = (model or "").strip()

    if provider == "local" or model.lower().startswith("local/"):
        return PriceQuote(
            input_per_1m=Decimal(0),
            output_per_1m=Decimal(0),
            source=PRICE_SOURCE_LOCAL,
        )

    override = _lookup_override(provider, model)
    if override is not None:
        return PriceQuote(
            input_per_1m=override["input_per_1m"],
            output_per_1m=override["output_per_1m"],
            source=PRICE_SOURCE_OVERRIDE,
        )

    entry = _lookup_litellm(provider, model)
    if entry is not None:
        input_per_token = _as_decimal(entry.get("input_cost_per_token"))
        output_per_token = _as_decimal(entry.get("output_cost_per_token"))
        if input_per_token is not None or output_per_token is not None:
            return PriceQuote(
                input_per_1m=(input_per_token or Decimal(0)) * Decimal(1000000),
                output_per_1m=(output_per_token or Decimal(0)) * Decimal(1000000),
                source=PRICE_SOURCE_LITELLM,
            )

    return PriceQuote(
        input_per_1m=None,
        output_per_1m=None,
        source=PRICE_SOURCE_UNKNOWN,
    )


def calculate_cost(
    quote: PriceQuote, prompt_tokens: int, completion_tokens: int
) -> tuple[Decimal, Decimal, Decimal]:
    """Calculate input, output, and total cost from a resolved quote."""
    if quote.source == PRICE_SOURCE_UNKNOWN:
        return Decimal(0), Decimal(0), Decimal(0)
    input_price = quote.input_per_1m or Decimal(0)
    output_price = quote.output_per_1m or Decimal(0)
    input_cost = _quantize(
        Decimal(max(prompt_tokens, 0)) * input_price / Decimal(1000000)
    )
    output_cost = _quantize(
        Decimal(max(completion_tokens, 0)) * output_price / Decimal(1000000)
    )
    return input_cost, output_cost, _quantize(input_cost + output_cost)


def litellm_cost(
    model: str,
    prompt_tokens: int,
    completion_tokens: int,
    *,
    usage_object: Any = None,
    call_type: str = "completion",
) -> tuple[Decimal, Decimal, Decimal] | None:
    """Use LiteLLM's cost engine, which understands provider-specific pricing.

    Returns ``(input_cost, output_cost, total_cost)`` or ``None`` when LiteLLM
    cannot price the model.
    """
    try:
        prompt_cost, completion_cost = litellm.cost_per_token(
            model=model,
            prompt_tokens=max(prompt_tokens, 0),
            completion_tokens=max(completion_tokens, 0),
            usage_object=usage_object,
            call_type=call_type,  # type: ignore[arg-type]
        )
        input_cost = _quantize(Decimal(str(prompt_cost or 0)))
        output_cost = _quantize(Decimal(str(completion_cost or 0)))
        return input_cost, output_cost, _quantize(input_cost + output_cost)
    except Exception as exc:
        logger.debug(
            "LiteLLM could not price model %s (%s); falling back to the static quote.",
            model,
            type(exc).__name__,
        )
        return None
