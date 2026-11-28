from typing import Any

from app.db.session import AsyncSessionLocal
from app.mcp.auth.actor import get_actor_context
from app.modules.mcp.services.job_service import get_workspace_job_status as lookup_job_status


async def get_workspace_job_status(
    workspace_id: str,
    job_id: str,
    job_kind: str | None = None,
) -> dict[str, Any]:
    if not job_id.strip():
        raise ValueError("job_id is required")

    actor = get_actor_context(workspace_id)
    async with AsyncSessionLocal() as db:
        return await lookup_job_status(db, actor, job_id.strip(), job_kind=job_kind)
