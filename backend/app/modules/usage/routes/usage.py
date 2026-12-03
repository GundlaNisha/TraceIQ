import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.cache import cached
from app.core.deps import get_active_workspace_id, get_current_user
from app.core.exceptions import ForbiddenError, NotFoundError
from app.db.session import get_db
from app.modules.auth.models.user import User
from app.modules.requirement.models.req import Requirement
from app.modules.traceability.routes.traceability import require_traceability_access
from app.modules.usage.schemas.usage import UsageSummaryResponse
from app.modules.usage.services.aggregation import get_usage_summary

router = APIRouter(prefix="/api/v1/usage", tags=["usage"])


def _usage_cache_key(*args, **kwargs) -> str:
    request = kwargs.get("request")
    current_user = kwargs.get("current_user")
    workspace_id = get_active_workspace_id(request)
    repository_id = kwargs.get("repository_id") or "all"
    requirement_id = kwargs.get("requirement_id") or "all"
    from_date = kwargs.get("from_date") or "start"
    to_date = kwargs.get("to_date") or "end"
    if workspace_id:
        return (
            f"ws:{workspace_id}:usage:v1:{repository_id}:{requirement_id}:"
            f"{from_date}:{to_date}"
        )
    return (
        f"user:{getattr(current_user, 'id', 'anonymous')}:usage:v1:{repository_id}:"
        f"{requirement_id}:{from_date}:{to_date}"
    )


def _parse_datetime(value: str | None, *, end_of_day: bool = False) -> datetime | None:
    if not value:
        return None
    try:
        parsed = datetime.fromisoformat(value)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=f"Invalid date: {value}") from exc
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=UTC)
    if len(value.strip()) <= 10:
        if end_of_day:
            parsed = parsed.replace(hour=23, minute=59, second=59, microsecond=999999)
        else:
            parsed = parsed.replace(hour=0, minute=0, second=0, microsecond=0)
    return parsed


@router.get(
    "/summary",
    response_model=UsageSummaryResponse,
    dependencies=[Depends(require_traceability_access)],
)
@cached(ttl=15, key_builder=_usage_cache_key)
async def get_usage_summary_endpoint(
    request: Request,
    repository_id: str | None = Query(None),
    requirement_id: str | None = Query(None),
    from_date: str | None = Query(None, alias="from"),
    to_date: str | None = Query(None, alias="to"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> UsageSummaryResponse:
    """Return per-service, per-model, and per-requirement AI token/cost rollups."""
    workspace_id = get_active_workspace_id(request)

    repository_uuid: uuid.UUID | None = None
    if repository_id:
        try:
            repository_uuid = uuid.UUID(repository_id)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail="Invalid repository ID") from exc

    requirement_uuid: uuid.UUID | None = None
    if requirement_id:
        try:
            requirement_uuid = uuid.UUID(requirement_id)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail="Invalid requirement ID") from exc
        requirement = await db.get(Requirement, requirement_uuid)
        if requirement is None:
            raise NotFoundError("Requirement not found")
        if workspace_id and requirement.workspace_id != workspace_id:
            raise ForbiddenError("Requirement does not belong to this workspace")
        if not workspace_id and requirement.user_id != current_user.id:
            raise ForbiddenError("Not authorized to view this requirement")

    return await get_usage_summary(
        db,
        workspace_id=workspace_id,
        user_id=str(current_user.id),
        repository_id=repository_uuid,
        requirement_id=requirement_uuid,
        from_date=_parse_datetime(from_date),
        to_date=_parse_datetime(to_date, end_of_day=True),
    )
