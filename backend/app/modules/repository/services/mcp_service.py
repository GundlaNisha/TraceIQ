from typing import Any
from uuid import UUID

from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.cache import cache
from app.mcp.auth.actor import ActorContext
from app.mcp.policy.workspace import require_workspace_role
from app.modules.audit.models.audit import AuditLog
from app.modules.mcp.services.job_service import register_mcp_job
from app.modules.repository.models.repo import Repository, RepositorySnapshot, SyncStatus
from app.modules.workspace.models.workspace import WorkspaceRole


async def list_workspace_repositories(
    db: AsyncSession,
    actor: ActorContext,
    limit: int,
    offset: int,
) -> dict[str, Any]:
    result = await db.execute(
        select(Repository)
        .where(Repository.workspace_id == actor.workspace_id)
        .order_by(Repository.name, Repository.id)
        .limit(limit)
        .offset(offset)
    )
    repositories = result.scalars().all()
    return {
        "items": [
            {
                "id": str(repository.id),
                "name": repository.name,
                "repo_url": repository.repo_url,
                "default_branch": repository.default_branch,
                "sync_status": repository.sync_status.value,
                "is_private": repository.is_private,
            }
            for repository in repositories
        ],
        "limit": limit,
        "offset": offset,
    }


async def search_workspace_repository_code(
    db: AsyncSession,
    actor: ActorContext,
    repository_id: UUID,
    query: str,
    top_k: int = 8,
) -> dict[str, Any]:
    await require_workspace_role(db, actor, actor.workspace_id, WorkspaceRole.viewer)
    repo = await db.get(Repository, repository_id)
    if repo is None or repo.workspace_id != actor.workspace_id:
        raise PermissionError("Repository is outside the authorized workspace")

    from app.modules.retrieval.services.semantic import hybrid_code_search

    results = await hybrid_code_search(
        db,
        query,
        repository_id,
        top_k=top_k,
    )
    return {
        "repository_id": str(repo.id),
        "repository_name": repo.name,
        "query": query,
        "items": results,
    }


async def read_workspace_repository_file(
    db: AsyncSession,
    actor: ActorContext,
    repository_id: UUID,
    file_path: str,
    start_line: int | None = None,
    end_line: int | None = None,
) -> dict[str, Any]:
    await require_workspace_role(db, actor, actor.workspace_id, WorkspaceRole.viewer)
    repo = await db.get(Repository, repository_id)
    if repo is None or repo.workspace_id != actor.workspace_id:
        raise PermissionError("Repository is outside the authorized workspace")

    from app.modules.agent.tools.codebase_tools import read_source_file_snippet_fn

    return await read_source_file_snippet_fn(
        str(repository_id),
        file_path,
        start_line=start_line,
        end_line=end_line,
        db=db,
    )


async def sync_workspace_repository(
    db: AsyncSession,
    actor: ActorContext,
    repository_id: UUID,
) -> dict[str, Any]:
    await require_workspace_role(db, actor, actor.workspace_id, WorkspaceRole.member)
    repo = await db.get(Repository, repository_id)
    if repo is None or repo.workspace_id != actor.workspace_id:
        raise PermissionError("Repository is outside the authorized workspace")

    repo.sync_status = SyncStatus.syncing
    db.add(
        AuditLog(
            user_id=actor.user_id,
            action="mcp.repo.resync",
            resource_type="repository",
            resource_id=str(repo.id),
        )
    )
    await db.commit()
    await cache.delete_pattern(f"repo:{repo.id}:detail*")
    await cache.invalidate_workspace(actor.workspace_id, "repos")

    from app.workers.repo_sync import sync_repository

    task = sync_repository.delay(str(repo.id), actor.user_id)
    job_id = str(getattr(task, "id", None) or repo.id)
    await register_mcp_job(
        job_id,
        workspace_id=actor.workspace_id,
        kind="repo_sync",
        target_id=str(repo.id),
        user_id=actor.user_id,
    )
    return {
        "job_id": job_id,
        "job_kind": "repo_sync",
        "repository_id": str(repo.id),
        "sync_status": repo.sync_status.value,
    }


async def reindex_workspace_repository(
    db: AsyncSession,
    actor: ActorContext,
    repository_id: UUID,
) -> dict[str, Any]:
    await require_workspace_role(db, actor, actor.workspace_id, WorkspaceRole.member)
    repo = await db.get(Repository, repository_id)
    if repo is None or repo.workspace_id != actor.workspace_id:
        raise PermissionError("Repository is outside the authorized workspace")

    snapshot = (
        await db.execute(
            select(RepositorySnapshot)
            .where(RepositorySnapshot.repository_id == repo.id)
            .order_by(desc(RepositorySnapshot.created_at))
            .limit(1)
        )
    ).scalar_one_or_none()
    if snapshot is None:
        raise ValueError("Repository has no snapshot yet; sync the repository first")

    db.add(
        AuditLog(
            user_id=actor.user_id,
            action="mcp.repo.reindex",
            resource_type="repository",
            resource_id=str(repo.id),
        )
    )
    await db.commit()

    from app.workers.repo_index import index_repository

    task = index_repository.delay(str(repo.id), str(snapshot.id))
    job_id = str(getattr(task, "id", None) or snapshot.id)
    await register_mcp_job(
        job_id,
        workspace_id=actor.workspace_id,
        kind="repo_reindex",
        target_id=str(repo.id),
        user_id=actor.user_id,
    )
    return {
        "job_id": job_id,
        "job_kind": "repo_reindex",
        "repository_id": str(repo.id),
        "snapshot_id": str(snapshot.id),
        "status": "queued",
    }
