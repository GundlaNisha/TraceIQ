import hashlib
import json
from typing import cast

from app.ai.context.builder import build_graph_augmented_context
from app.ai.parsers.schemas import (
    ImpactAnalysisOutput,
    PRReviewOutput,
)
from app.ai.prompts import impact as impact_prompts
from app.ai.prompts import pr_review as pr_review_prompts
from app.ai.providers.openai_adapter import LiteLLMAdapter
from app.core.cache import cache
from app.core.config import settings
from pydantic import BaseModel

_adapter = LiteLLMAdapter()
_AI_RESULT_CACHE_TTL_SECONDS = 15 * 60


async def _complete_cached(
    system_prompt: str,
    user_prompt: str,
    response_model: type[BaseModel],
    cache_scope: str | None,
) -> BaseModel:
    """Cache exact structured requests briefly; fail open when Redis is unavailable."""
    if not cache_scope:
        return await _adapter.complete(system_prompt, user_prompt, response_model)

    provider_fingerprint = "|".join(
        (
            settings.ai_strategy,
            settings.ai_provider_order,
            settings.gemini_model,
            settings.opencode_model,
            settings.opencode_base_url,
            settings.groq_model,
            settings.llm_model,
            settings.llm_base_url,
            settings.openai_api_base,
            str(settings.ai_structured_max_tokens),
        )
    )
    schema_fingerprint = json.dumps(
        response_model.model_json_schema(), sort_keys=True, separators=(",", ":")
    )
    request_hash = hashlib.sha256()
    for part in (
        "structured-ai-cache-v1",
        cache_scope,
        provider_fingerprint,
        schema_fingerprint,
        system_prompt,
        user_prompt,
    ):
        encoded = part.encode("utf-8")
        request_hash.update(len(encoded).to_bytes(8, "big"))
        request_hash.update(encoded)
    cache_key = f"ai:structured:v1:{request_hash.hexdigest()}"

    cached_result = await cache.get(cache_key)
    if isinstance(cached_result, dict):
        try:
            return response_model.model_validate(cached_result)
        except Exception:
            await cache.delete(cache_key)

    result = await _adapter.complete(system_prompt, user_prompt, response_model)
    await cache.set(
        cache_key,
        result.model_dump(mode="json"),
        ttl=_AI_RESULT_CACHE_TTL_SECONDS,
    )
    return result


async def dispatch_impact_analysis(
    requirement_text: str,
    chunks: list[dict],
    dependencies: list[dict] | None = None,
    project_documents: list[dict[str, str]] | None = None,
    cache_scope: str | None = None,
) -> ImpactAnalysisOutput:
    context = build_graph_augmented_context(chunks, dependencies)
    system = impact_prompts.IMPACT_SYSTEM
    user = impact_prompts.build_impact_prompt(
        requirement_text, context, project_documents
    )
    return cast(
        ImpactAnalysisOutput,
        await _complete_cached(system, user, ImpactAnalysisOutput, cache_scope),
    )


async def dispatch_pr_review(
    pr_title: str,
    pr_diff: str,
    requirement_text: str = "",
    analysis_context: str = "",
    ci_context: str = "",
    cache_scope: str | None = None,
    project_documents: list[dict[str, str]] | None = None,
) -> PRReviewOutput:
    system = pr_review_prompts.PR_REVIEW_SYSTEM
    user = pr_review_prompts.build_pr_review_prompt(
        pr_title,
        pr_diff,
        requirement_text,
        analysis_context,
        ci_context,
        project_documents,
    )
    return cast(
        PRReviewOutput,
        await _complete_cached(system, user, PRReviewOutput, cache_scope),
    )
