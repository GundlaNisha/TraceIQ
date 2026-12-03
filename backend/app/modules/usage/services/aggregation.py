"""SQL rollups for the AI usage and cost summary API."""

from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.repository.models.repo import Repository
from app.modules.requirement.models.req import Requirement
from app.modules.usage.models.usage import AIUsageEvent
from app.modules.usage.schemas.usage import (
    UsageGroup,
    UsageModelBreakdown,
    UsageRequirementBreakdown,
    UsageSummaryResponse,
    UsageTotals,
)

SERVICE_LABELS: dict[str, str] = {
    "repo_indexing": "Repository Indexing",
    "retrieval": "Code Search",
    "impact_analysis": "Impact Analysis",
    "pr_review": "PR Review",
    "agent_chat": "Agent Chat",
    "agent_verify": "Agent Verification",
    "agent_draft": "Agent PR Draft",
    "agent_classification": "Agent Routing",
    "other": "Other",
}


def _service_label(service: str) -> str:
    return SERVICE_LABELS.get(service, service.replace("_", " ").title())


def _as_decimal(value: Any) -> Decimal:
    if value is None:
        return Decimal(0)
    if isinstance(value, Decimal):
        return value
    return Decimal(str(value))


def _base_conditions(
    *,
    workspace_id: uuid.UUID | None,
    user_id: str | None,
    repository_id: uuid.UUID | None,
    requirement_id: uuid.UUID | None,
    from_date: datetime | None,
    to_date: datetime | None,
) -> list[Any]:
    conditions: list[Any] = []
    if workspace_id is not None:
        conditions.append(AIUsageEvent.workspace_id == workspace_id)
    elif user_id is not None:
        conditions.append(AIUsageEvent.user_id == user_id)
    if repository_id is not None:
        conditions.append(AIUsageEvent.repository_id == repository_id)
    if requirement_id is not None:
        conditions.append(AIUsageEvent.requirement_id == requirement_id)
    if from_date is not None:
        conditions.append(AIUsageEvent.created_at >= from_date)
    if to_date is not None:
        conditions.append(AIUsageEvent.created_at <= to_date)
    return conditions


async def get_usage_summary(
    db: AsyncSession,
    *,
    workspace_id: uuid.UUID | None,
    user_id: str | None,
    repository_id: uuid.UUID | None = None,
    requirement_id: uuid.UUID | None = None,
    from_date: datetime | None = None,
    to_date: datetime | None = None,
) -> UsageSummaryResponse:
    conditions = _base_conditions(
        workspace_id=workspace_id,
        user_id=user_id,
        repository_id=repository_id,
        requirement_id=requirement_id,
        from_date=from_date,
        to_date=to_date,
    )

    success = AIUsageEvent.status == "success"
    failed = AIUsageEvent.status == "failed"
    cache_hit = AIUsageEvent.status == "cache_hit"
    unpriced = success & (AIUsageEvent.pricing_source == "unknown")

    totals_stmt = select(
        func.count().label("calls"),
        func.count().filter(success).label("successful_calls"),
        func.count().filter(failed).label("failed_calls"),
        func.count().filter(cache_hit).label("cache_hits"),
        func.coalesce(func.sum(AIUsageEvent.prompt_tokens).filter(success), 0).label(
            "input_tokens"
        ),
        func.coalesce(func.sum(AIUsageEvent.completion_tokens).filter(success), 0).label(
            "output_tokens"
        ),
        func.coalesce(func.sum(AIUsageEvent.total_tokens).filter(success), 0).label(
            "total_tokens"
        ),
        func.coalesce(func.sum(AIUsageEvent.total_cost).filter(success), 0).label(
            "cost"
        ),
        func.count().filter(unpriced).label("unpriced_calls"),
    ).where(*conditions)
    totals_row = (await db.execute(totals_stmt)).one()

    totals = UsageTotals(
        calls=int(totals_row.calls or 0),
        successful_calls=int(totals_row.successful_calls or 0),
        failed_calls=int(totals_row.failed_calls or 0),
        cache_hits=int(totals_row.cache_hits or 0),
        input_tokens=int(totals_row.input_tokens or 0),
        output_tokens=int(totals_row.output_tokens or 0),
        total_tokens=int(totals_row.total_tokens or 0),
        cost=_as_decimal(totals_row.cost),
        unpriced_calls=int(totals_row.unpriced_calls or 0),
    )

    model_stmt = (
        select(
            AIUsageEvent.service,
            AIUsageEvent.provider,
            AIUsageEvent.model,
            func.count().label("calls"),
            func.count().filter(success).label("successful_calls"),
            func.count().filter(failed).label("failed_calls"),
            func.count().filter(cache_hit).label("cache_hits"),
            func.coalesce(
                func.sum(AIUsageEvent.prompt_tokens).filter(success), 0
            ).label("input_tokens"),
            func.coalesce(
                func.sum(AIUsageEvent.completion_tokens).filter(success), 0
            ).label("output_tokens"),
            func.coalesce(
                func.sum(AIUsageEvent.total_tokens).filter(success), 0
            ).label("total_tokens"),
            func.coalesce(
                func.sum(AIUsageEvent.total_cost).filter(success), 0
            ).label("cost"),
            func.count().filter(unpriced).label("unpriced_calls"),
        )
        .where(*conditions)
        .group_by(AIUsageEvent.service, AIUsageEvent.provider, AIUsageEvent.model)
    )
    model_rows = (await db.execute(model_stmt)).all()

    groups_by_service: dict[str, dict[str, Any]] = {}
    for row in model_rows:
        service = row.service
        group = groups_by_service.setdefault(
            service,
            {
                "calls": 0,
                "successful_calls": 0,
                "failed_calls": 0,
                "cache_hits": 0,
                "input_tokens": 0,
                "output_tokens": 0,
                "total_tokens": 0,
                "cost": Decimal(0),
                "unpriced_calls": 0,
                "models": [],
            },
        )
        model_cost = _as_decimal(row.cost)
        model_calls = int(row.successful_calls or 0)
        group["calls"] += model_calls
        group["successful_calls"] += model_calls
        group["failed_calls"] += int(row.failed_calls or 0)
        group["cache_hits"] += int(row.cache_hits or 0)
        group["input_tokens"] += int(row.input_tokens or 0)
        group["output_tokens"] += int(row.output_tokens or 0)
        group["total_tokens"] += int(row.total_tokens or 0)
        group["cost"] += model_cost
        group["unpriced_calls"] += int(row.unpriced_calls or 0)
        group["models"].append(
            UsageModelBreakdown(
                provider=row.provider,
                model=row.model,
                calls=model_calls,
                failed_calls=int(row.failed_calls or 0),
                cache_hits=int(row.cache_hits or 0),
                input_tokens=int(row.input_tokens or 0),
                output_tokens=int(row.output_tokens or 0),
                total_tokens=int(row.total_tokens or 0),
                cost=model_cost,
                unpriced_calls=int(row.unpriced_calls or 0),
            )
        )

    groups: list[UsageGroup] = []
    for service, data in groups_by_service.items():
        models = sorted(
            data["models"],
            key=lambda item: (item.cost, item.total_tokens),
            reverse=True,
        )
        groups.append(
            UsageGroup(
                service=service,
                label=_service_label(service),
                calls=data["calls"],
                failed_calls=data["failed_calls"],
                cache_hits=data["cache_hits"],
                input_tokens=data["input_tokens"],
                output_tokens=data["output_tokens"],
                total_tokens=data["total_tokens"],
                cost=data["cost"],
                unpriced_calls=data["unpriced_calls"],
                models=models,
            )
        )
    groups.sort(key=lambda item: (item.cost, item.total_tokens), reverse=True)

    requirement_stmt = (
        select(
            AIUsageEvent.requirement_id,
            AIUsageEvent.repository_id,
            Requirement.title,
            Repository.name.label("repository_name"),
            func.count().filter(success).label("calls"),
            func.coalesce(
                func.sum(AIUsageEvent.prompt_tokens).filter(success), 0
            ).label("input_tokens"),
            func.coalesce(
                func.sum(AIUsageEvent.completion_tokens).filter(success), 0
            ).label("output_tokens"),
            func.coalesce(
                func.sum(AIUsageEvent.total_tokens).filter(success), 0
            ).label("total_tokens"),
            func.coalesce(
                func.sum(AIUsageEvent.total_cost).filter(success), 0
            ).label("cost"),
            func.count().filter(unpriced).label("unpriced_calls"),
        )
        .join(Requirement, Requirement.id == AIUsageEvent.requirement_id)
        .outerjoin(Repository, Repository.id == AIUsageEvent.repository_id)
        .where(*conditions, AIUsageEvent.requirement_id.isnot(None), success)
        .group_by(
            AIUsageEvent.requirement_id,
            AIUsageEvent.repository_id,
            Requirement.title,
            Repository.name,
        )
    )
    requirement_rows = (await db.execute(requirement_stmt)).all()
    by_requirement = [
        UsageRequirementBreakdown(
            requirement_id=row.requirement_id,
            repository_id=row.repository_id,
            title=row.title or "Untitled requirement",
            repository_name=row.repository_name,
            calls=int(row.calls or 0),
            input_tokens=int(row.input_tokens or 0),
            output_tokens=int(row.output_tokens or 0),
            total_tokens=int(row.total_tokens or 0),
            cost=_as_decimal(row.cost),
            unpriced_calls=int(row.unpriced_calls or 0),
        )
        for row in requirement_rows
    ]
    by_requirement.sort(key=lambda item: (item.cost, item.total_tokens), reverse=True)

    tracking_since_stmt = select(func.min(AIUsageEvent.created_at)).where(*conditions)
    tracking_since = (await db.execute(tracking_since_stmt)).scalar_one_or_none()

    return UsageSummaryResponse(
        tracking_since=tracking_since,
        currency="USD",
        totals=totals,
        groups=groups,
        by_requirement=by_requirement,
    )
