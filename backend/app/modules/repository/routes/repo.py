import uuid
from urllib.parse import urlparse

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.cache import cache, cached
from app.core.deps import get_active_workspace_id, get_current_user
from app.db.session import get_db
from app.modules.auth.models.user import User
from app.modules.repository.models.repo import Repository
from app.modules.repository.schemas.repo import (
    RepoCreate,
    RepoResponse,
    RepoSettingsUpdate,
)
from app.modules.requirement.models.req import Requirement
from app.workers.repo_sync import sync_repository

router = APIRouter(prefix="/api/v1/repositories", tags=["repositories"])


from app.modules.workspace.models.workspace import Workspace, WorkspaceMember


def _repo_list_cache_key(*args, **kwargs) -> str:
    current_user = kwargs.get("current_user")
    request = kwargs.get("request")
    workspace_id = kwargs.get("workspace_id")
    all_param = kwargs.get("all", False)
    target_ws = None if all_param else (workspace_id or get_active_workspace_id(request))
    if target_ws:
        return f"ws:{target_ws}:repos"
    return f"user:{current_user.id}:repos:all={all_param}"


async def require_repository_list_access(
    request: Request,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> None:
    if request.query_params.get("all", "false").lower() == "true":
        return
    raw_workspace_id = request.query_params.get("workspace_id") or request.headers.get("X-Workspace-Id")
    if not raw_workspace_id:
        return
    try:
        workspace_id = uuid.UUID(raw_workspace_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Invalid workspace id") from exc
    is_member = await db.scalar(
        select(WorkspaceMember.id).where(
            WorkspaceMember.workspace_id == workspace_id,
            WorkspaceMember.user_id == current_user.id,
        )
    )
    if is_member is None:
        raise HTTPException(status_code=403, detail="Not a member of this workspace")


async def require_repository_access(
    repo_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> None:
    try:
        repo_uuid = uuid.UUID(repo_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Invalid repo UUID") from exc
    repo = await db.get(Repository, repo_uuid)
    if repo is None:
        raise HTTPException(status_code=404, detail="Repository not found")
    if repo.workspace_id:
        is_member = await db.scalar(
            select(WorkspaceMember.id).where(
                WorkspaceMember.workspace_id == repo.workspace_id,
                WorkspaceMember.user_id == current_user.id,
            )
        )
        if is_member is not None:
            return
    elif repo.user_id == current_user.id:
        return
    raise HTTPException(status_code=403, detail="Not authorized to view this repository")


@router.get(
    "",
    response_model=list[RepoResponse],
    dependencies=[Depends(require_repository_list_access)],
)
@cached(ttl=300, key_builder=_repo_list_cache_key)
async def list_repositories(
    request: Request,
    workspace_id: uuid.UUID | None = None,
    all: bool = False,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    target_ws = None if all else (workspace_id or get_active_workspace_id(request))

    base_query = (
        select(
            Repository,
            Workspace.name.label("workspace_name"),
        )
        .outerjoin(Workspace, Repository.workspace_id == Workspace.id)
    )

    if target_ws:
        member_res = await db.execute(
            select(WorkspaceMember).where(
                WorkspaceMember.workspace_id == target_ws,
                WorkspaceMember.user_id == current_user.id,
            )
        )
        if not member_res.scalar_one_or_none():
            raise HTTPException(status_code=403, detail="Not a member of this workspace")

        stmt = base_query.where(Repository.workspace_id == target_ws).order_by(Repository.created_at.desc())
        result = await db.execute(stmt)
    else:
        user_ws_subq = select(WorkspaceMember.workspace_id).where(
            WorkspaceMember.user_id == current_user.id
        )
        stmt = base_query.where(
            (Repository.user_id == current_user.id)
            | (Repository.workspace_id.in_(user_ws_subq))
        ).order_by(Repository.created_at.desc())
        result = await db.execute(stmt)

    rows = result.all()
    repos = []
    for r, ws_name in rows:
        repos.append(
            RepoResponse(
                id=r.id,
                repo_url=r.repo_url,
                name=r.name,
                sync_status=r.sync_status,
                default_branch=r.default_branch,
                github_installation_id=r.github_installation_id,
                is_private=r.is_private,
                auto_review_prs=r.auto_review_prs if r.auto_review_prs is not None else True,
                auto_post_comments=r.auto_post_comments if r.auto_post_comments is not None else True,
                default_requirement_id=r.default_requirement_id,
                workspace_id=r.workspace_id,
                workspace_name=ws_name,
                created_at=r.created_at,
            )
        )
    return repos


from app.modules.github.models.installation import GithubInstallation


@router.post("", response_model=RepoResponse, status_code=201)
async def add_repository(
    body: RepoCreate,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    url_str = str(body.repo_url)
    parsed = urlparse(url_str)
    path = parsed.path.strip("/")
    path = path.removesuffix(".git")
    parts = [p for p in path.split("/") if p]
    if len(parts) >= 2:
        name = f"{parts[-2]}/{parts[-1]}"
    elif len(parts) == 1:
        name = parts[0]
    else:
        name = "repository"

    # Auto-link github installation if user has one
    inst_res = await db.execute(
        select(GithubInstallation).where(GithubInstallation.user_id == current_user.id)
    )
    inst = inst_res.scalar_one_or_none()
    installation_id = inst.installation_id if inst else None

    # Resolve target workspace
    target_ws = body.workspace_id or get_active_workspace_id(request)
    ws_name = None
    if target_ws:
        from app.modules.workspace.models.workspace import Workspace, WorkspaceMember, WorkspaceRole

        member_res = await db.execute(
            select(WorkspaceMember, Workspace.name).join(
                Workspace, WorkspaceMember.workspace_id == Workspace.id
            ).where(
                WorkspaceMember.workspace_id == target_ws,
                WorkspaceMember.user_id == current_user.id,
            )
        )
        mem_row = member_res.first()
        if not mem_row:
            raise HTTPException(status_code=403, detail="Not authorized to add repository to this workspace")
        mem, ws_name = mem_row
        if mem.role == WorkspaceRole.viewer:
            raise HTTPException(status_code=403, detail="Viewers cannot add repositories to a workspace")

    repo = Repository(
        user_id=current_user.id,
        name=name,
        repo_url=url_str,
        github_installation_id=installation_id,
        workspace_id=target_ws,
        auto_review_prs=True,
        auto_post_comments=True,
    )
    db.add(repo)
    await db.commit()
    await db.refresh(repo)
    await cache.invalidate_user(current_user.id, "repos")
    if target_ws:
        await cache.invalidate_workspace(target_ws)

    sync_repository.delay(str(repo.id), str(current_user.id))
    return RepoResponse(
        id=repo.id,
        repo_url=repo.repo_url,
        name=repo.name,
        sync_status=repo.sync_status,
        default_branch=repo.default_branch,
        github_installation_id=repo.github_installation_id,
        is_private=repo.is_private,
        auto_review_prs=repo.auto_review_prs if repo.auto_review_prs is not None else True,
        auto_post_comments=repo.auto_post_comments if repo.auto_post_comments is not None else True,
        default_requirement_id=repo.default_requirement_id,
        workspace_id=repo.workspace_id,
        workspace_name=ws_name,
        created_at=repo.created_at,
    )


@router.get(
    "/{repo_id}",
    response_model=RepoResponse,
    dependencies=[Depends(require_repository_access)],
)
@cached(ttl=300, prefix="repo:{repo_id}:detail")
async def get_repository(
    repo_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    try:
        repo_uuid = uuid.UUID(repo_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid repo UUID")

    stmt = (
        select(Repository, Workspace.name.label("workspace_name"))
        .outerjoin(Workspace, Repository.workspace_id == Workspace.id)
        .where(Repository.id == repo_uuid)
    )
    res = await db.execute(stmt)
    row = res.first()
    if not row:
        raise HTTPException(status_code=404, detail="Repository not found")

    repo, ws_name = row
    is_owner = repo.user_id == current_user.id
    if repo.workspace_id:
        from app.modules.workspace.models.workspace import WorkspaceMember

        member_res = await db.execute(
            select(WorkspaceMember).where(
                WorkspaceMember.workspace_id == repo.workspace_id,
                WorkspaceMember.user_id == current_user.id,
            )
        )
        if not member_res.scalar_one_or_none():
            raise HTTPException(status_code=403, detail="Not authorized to view this repository")
    elif not is_owner:
        raise HTTPException(status_code=403, detail="Not authorized to view this repository")

    return RepoResponse(
        id=repo.id,
        repo_url=repo.repo_url,
        name=repo.name,
        sync_status=repo.sync_status,
        default_branch=repo.default_branch,
        github_installation_id=repo.github_installation_id,
        is_private=repo.is_private,
        auto_review_prs=repo.auto_review_prs if repo.auto_review_prs is not None else True,
        auto_post_comments=repo.auto_post_comments if repo.auto_post_comments is not None else True,
        default_requirement_id=repo.default_requirement_id,
        workspace_id=repo.workspace_id,
        workspace_name=ws_name,
        created_at=repo.created_at,
    )


@router.patch("/{repo_id}/settings", response_model=RepoResponse)
async def update_repository_settings(
    repo_id: str,
    body: RepoSettingsUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    try:
        repo_uuid = uuid.UUID(repo_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid repo UUID")

    repo = await db.get(Repository, repo_uuid)
    if not repo:
        raise HTTPException(status_code=404, detail="Repository not found")

    is_owner = repo.user_id == current_user.id
    if not is_owner:
        raise HTTPException(status_code=403, detail="Only repository owner can change settings")

    if body.default_requirement_id is not None:
        req = await db.get(Requirement, body.default_requirement_id)
        if not req or req.user_id != current_user.id or req.repository_id != repo_uuid:
            raise HTTPException(
                status_code=400,
                detail="Default requirement not found or does not belong to this repository",
            )
        repo.default_requirement_id = body.default_requirement_id
    elif (
        "default_requirement_id" in body.model_fields_set
        and body.default_requirement_id is None
    ):
        repo.default_requirement_id = None

    if body.auto_review_prs is not None:
        repo.auto_review_prs = body.auto_review_prs

    if body.auto_post_comments is not None:
        repo.auto_post_comments = body.auto_post_comments

    if "workspace_id" in body.model_fields_set:
        if body.workspace_id is not None:
            from app.modules.workspace.models.workspace import WorkspaceMember, WorkspaceRole
            member_res = await db.execute(
                select(WorkspaceMember).where(
                    WorkspaceMember.workspace_id == body.workspace_id,
                    WorkspaceMember.user_id == current_user.id,
                )
            )
            mem = member_res.scalar_one_or_none()
            if not mem:
                raise HTTPException(status_code=403, detail="You are not a member of the target workspace")
            if mem.role == WorkspaceRole.viewer:
                raise HTTPException(status_code=403, detail="Viewers cannot transfer repositories into a workspace")
            repo.workspace_id = body.workspace_id
        else:
            repo.workspace_id = None

    await db.commit()
    await db.refresh(repo)
    await cache.delete_pattern(f"repo:{repo_id}:detail*")
    await cache.invalidate_user(current_user.id, "repos")
    if repo.workspace_id:
        await cache.invalidate_workspace(repo.workspace_id)

    ws_name = None
    if repo.workspace_id:
        from app.modules.workspace.models.workspace import Workspace
        ws = await db.get(Workspace, repo.workspace_id)
        ws_name = ws.name if ws else None

    return RepoResponse(
        id=repo.id,
        repo_url=repo.repo_url,
        name=repo.name,
        sync_status=repo.sync_status,
        default_branch=repo.default_branch,
        github_installation_id=repo.github_installation_id,
        is_private=repo.is_private,
        auto_review_prs=repo.auto_review_prs if repo.auto_review_prs is not None else True,
        auto_post_comments=repo.auto_post_comments if repo.auto_post_comments is not None else True,
        default_requirement_id=repo.default_requirement_id,
        workspace_id=repo.workspace_id,
        workspace_name=ws_name,
        created_at=repo.created_at,
    )


@router.delete("/{repo_id}", status_code=204)
async def delete_repository(
    repo_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    try:
        repo_uuid = uuid.UUID(repo_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid repo UUID")

    repo = await db.get(Repository, repo_uuid)
    if not repo:
        raise HTTPException(status_code=404, detail="Repository not found")

    is_owner = repo.user_id == current_user.id
    if repo.workspace_id:
        from app.modules.workspace.models.workspace import WorkspaceMember, WorkspaceRole

        member_res = await db.execute(
            select(WorkspaceMember).where(
                WorkspaceMember.workspace_id == repo.workspace_id,
                WorkspaceMember.user_id == current_user.id,
            )
        )
        mem = member_res.scalar_one_or_none()
        if not mem or mem.role not in (WorkspaceRole.owner, WorkspaceRole.admin):
            raise HTTPException(status_code=403, detail="Only workspace admins/owners can delete this repository")
    elif not is_owner:
        raise HTTPException(status_code=403, detail="Not authorized to delete this repository")

    ws_id_to_invalidate = repo.workspace_id

    # Cascading deletes
    from sqlalchemy import delete
    from app.modules.impact.models.impact import AnalysisJob, ImpactResult
    from app.modules.indexing.models.index_models import (
        CodeChunk,
        CodeDependency,
        CodeEmbedding,
        CodeSymbol,
        RepositoryFile,
    )
    from app.modules.pr.models.draft import PRDraft
    from app.modules.audit.models.audit import AuditLog
    from app.modules.project.models import ProjectRepository, ProjectRequirementRepository
    from app.modules.repository.models.repo import RepositorySnapshot
    from app.modules.requirement.models.req import Requirement, RequirementVersion
    from app.modules.review.models.rev_models import (
        CommitDiff,
        CommitEvent,
        PRFileDiff,
        PRReview,
        PRReviewFinding,
        ReviewFinding,
    )

    # Preserve project-wide requirements anchored to this repository where another
    # mapped project repository can become their compatibility anchor.
    project_requirements = await db.execute(select(Requirement).where(
        Requirement.repository_id == repo_uuid, Requirement.project_id.is_not(None)
    ))
    for requirement in project_requirements.scalars().all():
        replacement_repo_id = await db.scalar(
            select(ProjectRequirementRepository.repository_id)
            .join(ProjectRepository, ProjectRepository.repository_id == ProjectRequirementRepository.repository_id)
            .where(
                ProjectRequirementRepository.requirement_id == requirement.id,
                ProjectRequirementRepository.repository_id != repo_uuid,
                ProjectRepository.project_id == requirement.project_id,
            )
            .limit(1)
        )
        if replacement_repo_id is None:
            raise HTTPException(
                status_code=409,
                detail="Move or unmap this project's shared requirements before deleting its only mapped repository",
            )
        requirement.repository_id = replacement_repo_id

    # 1. PR Reviews, file diffs & findings
    subq_pr_rev = select(PRReview.id).where(PRReview.repository_id == repo_uuid)
    await db.execute(
        delete(PRReviewFinding).where(PRReviewFinding.pr_review_id.in_(subq_pr_rev))
    )
    await db.execute(
        delete(PRFileDiff).where(PRFileDiff.pr_review_id.in_(subq_pr_rev))
    )
    await db.execute(delete(PRReview).where(PRReview.repository_id == repo_uuid))

    # 2. PR Drafts (referencing either commit_events or requirements) & Commit Events
    subq_ce = select(CommitEvent.id).where(CommitEvent.repository_id == repo_uuid)
    subq_req = select(Requirement.id).where(
        Requirement.repository_id == repo_uuid, Requirement.project_id.is_(None)
    )
    await db.execute(
        delete(PRDraft).where(
            PRDraft.requirement_id.in_(subq_req) | PRDraft.commit_event_id.in_(subq_ce)
        )
    )
    await db.execute(
        delete(ReviewFinding).where(ReviewFinding.commit_event_id.in_(subq_ce))
    )
    await db.execute(delete(CommitDiff).where(CommitDiff.commit_event_id.in_(subq_ce)))
    await db.execute(delete(CommitEvent).where(CommitEvent.repository_id == repo_uuid))

    # 3. Requirements, analysis jobs, impact results, versions
    subq_jobs = select(AnalysisJob.id).where(
        AnalysisJob.requirement_id.in_(subq_req)
        | (AnalysisJob.repository_id == repo_uuid)
    )
    await db.execute(delete(ImpactResult).where(ImpactResult.job_id.in_(subq_jobs)))
    await db.execute(delete(AnalysisJob).where(AnalysisJob.id.in_(subq_jobs)))
    await db.execute(
        delete(RequirementVersion).where(
            RequirementVersion.requirement_id.in_(subq_req)
        )
    )
    await db.execute(delete(Requirement).where(
        Requirement.repository_id == repo_uuid, Requirement.project_id.is_(None)
    ))

    # 4. Code index & snapshots (delete child embeddings/symbols before chunks/files)
    subq_chunks = select(CodeChunk.id).where(CodeChunk.repository_id == repo_uuid)
    subq_files = select(RepositoryFile.id).where(
        RepositoryFile.repository_id == repo_uuid
    )
    await db.execute(delete(CodeEmbedding).where(CodeEmbedding.chunk_id.in_(subq_chunks)))
    await db.execute(delete(CodeSymbol).where(CodeSymbol.file_id.in_(subq_files)))
    await db.execute(delete(CodeChunk).where(CodeChunk.repository_id == repo_uuid))
    await db.execute(
        delete(CodeDependency).where(CodeDependency.repository_id == repo_uuid)
    )
    await db.execute(
        delete(RepositoryFile).where(RepositoryFile.repository_id == repo_uuid)
    )
    await db.execute(
        delete(RepositorySnapshot).where(RepositorySnapshot.repository_id == repo_uuid)
    )

    await db.delete(repo)
    db.add(AuditLog(
        user_id=current_user.id,
        action="repository.delete",
        resource_type="repository",
        resource_id=str(repo_uuid),
    ))
    await db.commit()
    await cache.delete_pattern(f"repo:{repo_id}:detail*")
    await cache.invalidate_user(current_user.id, "repos")
    if ws_id_to_invalidate:
        await cache.invalidate_workspace(ws_id_to_invalidate)


@router.post("/{repo_id}/sync", status_code=202)
@router.post("/{repo_id}/resync", status_code=202)
async def trigger_resync(
    repo_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    from app.modules.audit.models.audit import AuditLog

    try:
        repo_uuid = uuid.UUID(repo_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid repo UUID")

    repo = await db.get(Repository, repo_uuid)
    if not repo:
        raise HTTPException(status_code=404, detail="Repository not found")

    is_owner = repo.user_id == current_user.id
    if not is_owner and repo.workspace_id:
        from app.modules.workspace.models.workspace import WorkspaceMember, WorkspaceRole

        member_res = await db.execute(
            select(WorkspaceMember).where(
                WorkspaceMember.workspace_id == repo.workspace_id,
                WorkspaceMember.user_id == current_user.id,
            )
        )
        mem = member_res.scalar_one_or_none()
        if not mem or mem.role == WorkspaceRole.viewer:
            raise HTTPException(status_code=403, detail="Viewers cannot resync repositories")
    elif not is_owner:
        raise HTTPException(status_code=403, detail="Not authorized to resync this repository")

    repo.sync_status = "syncing"

    audit = AuditLog(
        user_id=str(current_user.id),
        action="repo.resync",
        resource_type="repository",
        resource_id=repo_id,
    )
    db.add(audit)
    await db.commit()
    await cache.delete_pattern(f"repo:{repo_id}:detail*")
    if repo.workspace_id:
        await cache.invalidate_workspace(repo.workspace_id, "repos")
    await cache.invalidate_user(current_user.id, "repos")

    sync_repository.delay(repo_id, str(current_user.id))
    return {"status": "syncing", "message": "Repository sync initiated"}


@router.post("/{repo_id}/cancel-sync", status_code=200)
async def cancel_repo_sync(
    repo_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    from app.modules.audit.models.audit import AuditLog

    try:
        repo_uuid = uuid.UUID(repo_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid repo UUID")

    repo = await db.get(Repository, repo_uuid)
    if not repo:
        raise HTTPException(status_code=404, detail="Repository not found")

    is_owner = repo.user_id == current_user.id
    if not is_owner and repo.workspace_id:
        from app.modules.workspace.models.workspace import WorkspaceMember, WorkspaceRole

        member_res = await db.execute(
            select(WorkspaceMember).where(
                WorkspaceMember.workspace_id == repo.workspace_id,
                WorkspaceMember.user_id == current_user.id,
            )
        )
        mem = member_res.scalar_one_or_none()
        if not mem or mem.role == WorkspaceRole.viewer:
            raise HTTPException(status_code=403, detail="Viewers cannot cancel sync")
    elif not is_owner:
        raise HTTPException(status_code=403, detail="Not authorized to cancel sync")

    repo.sync_status = "failed"

    audit = AuditLog(
        user_id=str(current_user.id),
        action="repo.cancel_sync",
        resource_type="repository",
        resource_id=repo_id,
    )
    db.add(audit)
    await db.commit()
    await cache.delete_pattern(f"repo:{repo_id}:detail*")
    if repo.workspace_id:
        await cache.invalidate_workspace(repo.workspace_id, "repos")
    await cache.invalidate_user(current_user.id, "repos")

    return {"status": "failed", "message": "Repository sync cancelled"}


@router.post("/{repo_id}/index", status_code=202)
async def trigger_index(
    repo_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    from app.modules.repository.models.repo import RepositorySnapshot
    from app.workers.repo_index import index_repository

    try:
        repo_uuid = uuid.UUID(repo_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid repo UUID")

    repo = await db.get(Repository, repo_uuid)
    if not repo:
        raise HTTPException(status_code=404, detail="Repository not found")

    is_owner = repo.user_id == current_user.id
    if not is_owner and repo.workspace_id:
        from app.modules.workspace.models.workspace import WorkspaceMember, WorkspaceRole

        member_res = await db.execute(
            select(WorkspaceMember).where(
                WorkspaceMember.workspace_id == repo.workspace_id,
                WorkspaceMember.user_id == current_user.id,
            )
        )
        mem = member_res.scalar_one_or_none()
        if not mem or mem.role == WorkspaceRole.viewer:
            raise HTTPException(status_code=403, detail="Viewers cannot index repositories")
    elif not is_owner:
        raise HTTPException(status_code=403, detail="Not authorized to index this repository")

    # Get latest snapshot
    result = await db.execute(
        select(RepositorySnapshot)
        .where(RepositorySnapshot.repository_id == repo_uuid)
        .order_by(RepositorySnapshot.created_at.desc())
        .limit(1)
    )
    snapshot = result.scalar_one_or_none()

    if not snapshot:
        raise HTTPException(
            status_code=400, detail="Repository has not been synced yet"
        )

    index_repository.delay(str(repo_uuid), str(snapshot.id))
    return {"job": "indexing_queued"}
