import asyncio
import logging
import re
import uuid
import hashlib
import unicodedata
from typing import Any

import httpx
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from pydantic import BaseModel, Field, StrictInt, field_validator
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.cache import cache
from app.core.deps import get_current_user
from app.core.exceptions import ForbiddenError, NotFoundError
from app.db.session import get_db
from app.modules.auth.models.user import User
from app.modules.audit.models.audit import AuditLog
from app.modules.github.models.installation import GithubInstallation
from app.modules.github.services.auth import get_installation_token
from app.modules.project.models import (
    Project,
    ProjectDocument,
    ProjectRepository,
    ProjectRequirementRepository,
)
from app.modules.project.document_parser import (
    DocumentParseError,
    SUPPORTED_DOCUMENT_SUFFIXES,
    extract_source_text,
)
from app.modules.repository.models.repo import Repository
from app.modules.requirement.models.req import Requirement, RequirementVersion
from app.modules.workspace.models.workspace import WorkspaceMember, WorkspaceRole

logger = logging.getLogger(__name__)
router = APIRouter(
    prefix="/api/v1/workspaces/{workspace_id}/projects", tags=["projects"]
)
MAX_SOURCE_DOCUMENT_BYTES = 1_048_576
MAX_SOURCE_DOCUMENTS_PER_UPLOAD = 10


def _audit(
    user_id: str, action: str, resource_type: str, resource_id: uuid.UUID
) -> AuditLog:
    return AuditLog(
        user_id=user_id,
        action=action,
        resource_type=resource_type,
        resource_id=str(resource_id),
    )


class ProjectCreate(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    description: str | None = Field(default=None, max_length=4000)

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Project name cannot be empty")
        return value


class ProjectUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=255)
    description: str | None = Field(default=None, max_length=4000)

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        if not value:
            raise ValueError("Project name cannot be empty")
        return value


class RepositoryLink(BaseModel):
    repository_id: uuid.UUID


class GitHubImport(BaseModel):
    repository_ids: list[StrictInt] = Field(min_length=1, max_length=100)
    installation_id: int | None = Field(default=None, gt=0)

    @field_validator("repository_ids")
    @classmethod
    def valid_repository_ids(cls, values: list[int]) -> list[int]:
        if any(value <= 0 for value in values):
            raise ValueError("GitHub repository IDs must be positive")
        return values


class RequirementCreate(BaseModel):
    title: str = Field(min_length=1, max_length=512)
    text: str = Field(min_length=1, max_length=100_000)
    repository_ids: list[uuid.UUID] = Field(min_length=1, max_length=100)

    @field_validator("title", "text")
    @classmethod
    def clean_requirement_text(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Requirement title and text cannot be empty")
        return value


class RequirementRepositoryUpdate(BaseModel):
    repository_ids: list[uuid.UUID] = Field(min_length=1, max_length=100)


async def _membership(
    db: AsyncSession, workspace_id: uuid.UUID, user_id: str
) -> WorkspaceMember:
    result = await db.execute(
        select(WorkspaceMember).where(
            WorkspaceMember.workspace_id == workspace_id,
            WorkspaceMember.user_id == user_id,
        )
    )
    member = result.scalar_one_or_none()
    if member is None:
        raise ForbiddenError("Not a member of this workspace")
    return member


def _admin(member: WorkspaceMember) -> None:
    if member.role not in {WorkspaceRole.owner, WorkspaceRole.admin}:
        raise ForbiddenError("Workspace admin permissions are required")


async def _project(
    db: AsyncSession, workspace_id: uuid.UUID, project_id: uuid.UUID
) -> Project:
    result = await db.execute(
        select(Project).where(
            Project.id == project_id, Project.workspace_id == workspace_id
        )
    )
    project = result.scalar_one_or_none()
    if project is None:
        raise NotFoundError("Project not found")
    return project


async def _user_installation(
    db: AsyncSession, user_id: str, installation_id: int | None
) -> GithubInstallation:
    stmt = select(GithubInstallation).where(GithubInstallation.user_id == user_id)
    if installation_id is not None:
        stmt = stmt.where(GithubInstallation.installation_id == installation_id)
    else:
        stmt = stmt.order_by(GithubInstallation.created_at.desc())
    result = await db.execute(stmt.limit(1))
    installation = result.scalar_one_or_none()
    if installation is None:
        raise HTTPException(
            status_code=409, detail="Connect a GitHub organization installation first"
        )
    return installation


def _slug(name: str) -> str:
    return (
        re.sub(r"-+", "-", re.sub(r"[^a-z0-9]+", "-", name.strip().lower())).strip("-")[
            :80
        ]
        or "project"
    )


def _owner_login(repository_data: dict[str, Any]) -> str | None:
    owner = repository_data.get("owner")
    login = owner.get("login") if isinstance(owner, dict) else None
    return login if isinstance(login, str) else None


@router.get("")
async def list_projects(
    workspace_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await _membership(db, workspace_id, current_user.id)
    repository_counts = (
        select(
            ProjectRepository.project_id.label("project_id"),
            func.count(ProjectRepository.repository_id).label("repository_count"),
        )
        .group_by(ProjectRepository.project_id)
        .subquery()
    )
    requirement_counts = (
        select(
            Requirement.project_id.label("project_id"),
            func.count(Requirement.id).label("requirement_count"),
        )
        .where(Requirement.project_id.is_not(None))
        .group_by(Requirement.project_id)
        .subquery()
    )
    rows = await db.execute(
        select(
            Project,
            func.coalesce(repository_counts.c.repository_count, 0),
            func.coalesce(requirement_counts.c.requirement_count, 0),
        )
        .outerjoin(repository_counts, repository_counts.c.project_id == Project.id)
        .outerjoin(requirement_counts, requirement_counts.c.project_id == Project.id)
        .where(Project.workspace_id == workspace_id)
        .order_by(Project.created_at.desc())
    )
    return [
        {
            "id": str(project.id),
            "workspace_id": str(project.workspace_id),
            "name": project.name,
            "slug": project.slug,
            "description": project.description,
            "created_at": project.created_at.isoformat(),
            "updated_at": project.updated_at.isoformat(),
            "repository_count": repository_count,
            "requirement_count": requirement_count,
        }
        for project, repository_count, requirement_count in rows.all()
    ]


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_project(
    workspace_id: uuid.UUID,
    body: ProjectCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    member = await _membership(db, workspace_id, current_user.id)
    _admin(member)
    name = body.name.strip()
    base = _slug(name)
    candidate, suffix = base, 1
    while (
        await db.execute(
            select(Project.id).where(
                Project.workspace_id == workspace_id, Project.slug == candidate
            )
        )
    ).scalar_one_or_none():
        candidate = f"{base[:72]}-{suffix}"
        suffix += 1
    project = Project(
        workspace_id=workspace_id,
        name=name,
        slug=candidate,
        description=body.description,
        created_by=current_user.id,
    )
    db.add(project)
    await db.flush()
    db.add(_audit(current_user.id, "project.create", "project", project.id))
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(
            status_code=409,
            detail="A project with this name was created concurrently; retry",
        ) from None
    await db.refresh(project)
    await cache.invalidate_workspace(workspace_id)
    return await _project_payload(db, project)


@router.get("/{project_id}")
async def get_project(
    workspace_id: uuid.UUID,
    project_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await _membership(db, workspace_id, current_user.id)
    return await _project_payload(db, await _project(db, workspace_id, project_id))


@router.patch("/{project_id}")
async def update_project(
    workspace_id: uuid.UUID,
    project_id: uuid.UUID,
    body: ProjectUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    member = await _membership(db, workspace_id, current_user.id)
    _admin(member)
    project = await _project(db, workspace_id, project_id)
    if body.name is not None:
        project.name = body.name.strip()
        base = _slug(project.name)
        candidate, suffix = base, 1
        while True:
            existing = await db.scalar(
                select(Project.id).where(
                    Project.workspace_id == workspace_id,
                    Project.slug == candidate,
                    Project.id != project.id,
                )
            )
            if existing is None:
                break
            candidate, suffix = f"{base[:72]}-{suffix}", suffix + 1
        project.slug = candidate
    if "description" in body.model_fields_set:
        project.description = body.description
    db.add(_audit(current_user.id, "project.update", "project", project.id))
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(
            status_code=409, detail="A project with this name already exists"
        ) from None
    await db.refresh(project)
    await cache.invalidate_workspace(workspace_id)
    return await _project_payload(db, project)


async def _project_payload(db: AsyncSession, project: Project) -> dict[str, Any]:
    repos = await db.execute(
        select(Repository)
        .join(ProjectRepository, ProjectRepository.repository_id == Repository.id)
        .where(ProjectRepository.project_id == project.id)
        .order_by(Repository.name)
    )
    req_count = await db.execute(
        select(Requirement.id).where(Requirement.project_id == project.id)
    )
    return {
        "id": str(project.id),
        "workspace_id": str(project.workspace_id),
        "name": project.name,
        "slug": project.slug,
        "description": project.description,
        "created_at": project.created_at.isoformat(),
        "updated_at": project.updated_at.isoformat(),
        "repository_count": len(repos.scalars().all()),
        "requirement_count": len(req_count.all()),
    }


@router.get("/{project_id}/repositories")
async def list_project_repositories(
    workspace_id: uuid.UUID,
    project_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await _membership(db, workspace_id, current_user.id)
    await _project(db, workspace_id, project_id)
    rows = await db.execute(
        select(Repository)
        .join(ProjectRepository, ProjectRepository.repository_id == Repository.id)
        .where(ProjectRepository.project_id == project_id)
        .order_by(Repository.name)
    )
    return rows.scalars().all()


@router.post("/{project_id}/repositories", status_code=status.HTTP_201_CREATED)
async def link_repository(
    workspace_id: uuid.UUID,
    project_id: uuid.UUID,
    body: RepositoryLink,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    member = await _membership(db, workspace_id, current_user.id)
    _admin(member)
    await _project(db, workspace_id, project_id)
    repo = await db.get(Repository, body.repository_id)
    if repo is None or (
        repo.workspace_id != workspace_id
        and not (repo.workspace_id is None and repo.user_id == current_user.id)
    ):
        raise NotFoundError("Repository not found in this workspace")
    if repo.workspace_id is None:
        repo.workspace_id = workspace_id
    exists = await db.execute(
        select(ProjectRepository.id).where(
            ProjectRepository.project_id == project_id,
            ProjectRepository.repository_id == repo.id,
        )
    )
    if exists.scalar_one_or_none() is None:
        db.add(
            ProjectRepository(
                project_id=project_id, repository_id=repo.id, linked_by=current_user.id
            )
        )
        db.add(
            _audit(current_user.id, "project.repository.link", "repository", repo.id)
        )
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        existing_link = await db.scalar(
            select(ProjectRepository.id).where(
                ProjectRepository.project_id == project_id,
                ProjectRepository.repository_id == body.repository_id,
            )
        )
        if existing_link is None:
            raise HTTPException(
                status_code=409, detail="Repository link changed concurrently; retry"
            ) from None
    await cache.invalidate_workspace(workspace_id)
    return {"linked": True, "repository_id": str(repo.id)}


@router.delete(
    "/{project_id}/repositories/{repository_id}", status_code=status.HTTP_204_NO_CONTENT
)
async def unlink_repository(
    workspace_id: uuid.UUID,
    project_id: uuid.UUID,
    repository_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    member = await _membership(db, workspace_id, current_user.id)
    _admin(member)
    await _project(db, workspace_id, project_id)
    result = await db.execute(
        select(ProjectRepository)
        .join(Repository, Repository.id == ProjectRepository.repository_id)
        .where(
            ProjectRepository.project_id == project_id,
            ProjectRepository.repository_id == repository_id,
            Repository.workspace_id == workspace_id,
        )
    )
    link = result.scalar_one_or_none()
    if link is None:
        raise NotFoundError("Project repository link not found")
    await db.delete(link)
    db.add(
        _audit(
            current_user.id, "project.repository.unlink", "repository", repository_id
        )
    )
    await db.commit()
    await cache.invalidate_workspace(workspace_id)


async def _github_inventory(installation_id: int) -> list[dict[str, Any]]:
    try:
        token = get_installation_token(installation_id)
    except Exception as exc:
        logger.warning("GitHub installation token unavailable (%s)", type(exc).__name__)
        raise HTTPException(
            status_code=502, detail="GitHub connection is temporarily unavailable"
        ) from None
    headers = {
        "Authorization": f"Bearer {token}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
    }
    repos: list[dict[str, Any]] = []
    url = "https://api.github.com/installation/repositories?per_page=100&page=1"
    try:
        async with httpx.AsyncClient(
            timeout=httpx.Timeout(15.0, connect=5.0)
        ) as client:
            for _ in range(20):
                response = await client.get(url, headers=headers)
                if response.status_code != 200:
                    raise HTTPException(
                        status_code=502,
                        detail="GitHub repository inventory is temporarily unavailable",
                    )
                try:
                    payload = response.json()
                except ValueError:
                    raise HTTPException(
                        status_code=502,
                        detail="GitHub returned an invalid repository inventory",
                    ) from None
                page = payload.get("repositories", [])
                if not isinstance(page, list):
                    raise HTTPException(
                        status_code=502,
                        detail="GitHub returned an invalid repository inventory",
                    )
                repos.extend(
                    item
                    for item in page
                    if isinstance(item, dict)
                    and isinstance(item.get("id"), int)
                    and not isinstance(item.get("id"), bool)
                    and isinstance(item.get("full_name"), str)
                    and isinstance(item.get("html_url"), str)
                )
                next_url = response.links.get("next", {}).get("url")
                if not next_url:
                    return repos
                if not next_url.startswith(
                    "https://api.github.com/installation/repositories?"
                ):
                    raise HTTPException(
                        status_code=502,
                        detail="GitHub returned an invalid pagination link",
                    )
                url = next_url
    except httpx.HTTPError:
        logger.warning("GitHub repository inventory request failed")
        raise HTTPException(
            status_code=502,
            detail="GitHub repository inventory is temporarily unavailable",
        ) from None
    if response.links.get("next"):
        raise HTTPException(
            status_code=413,
            detail="This installation has too many repositories for one sync; narrow the installation in GitHub",
        )
    return repos


@router.get("/{project_id}/github/installations")
async def github_installations(
    workspace_id: uuid.UUID,
    project_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    member = await _membership(db, workspace_id, current_user.id)
    _admin(member)
    await _project(db, workspace_id, project_id)
    result = await db.execute(
        select(GithubInstallation)
        .where(GithubInstallation.user_id == current_user.id)
        .order_by(GithubInstallation.account_name)
    )
    return [
        {"installation_id": item.installation_id, "account_name": item.account_name}
        for item in result.scalars().all()
    ]


@router.get("/{project_id}/github/repositories")
async def github_repositories(
    workspace_id: uuid.UUID,
    project_id: uuid.UUID,
    installation_id: int | None = Query(default=None, gt=0),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    member = await _membership(db, workspace_id, current_user.id)
    _admin(member)
    await _project(db, workspace_id, project_id)
    installation = await _user_installation(db, current_user.id, installation_id)
    inventory = await _github_inventory(installation.installation_id)
    linked = await db.execute(
        select(ProjectRepository.repository_id).where(
            ProjectRepository.project_id == project_id
        )
    )
    linked_ids = set(linked.scalars().all())
    existing = (
        await db.execute(
            select(Repository.github_repository_id, Repository.id).where(
                Repository.github_repository_id.in_([r["id"] for r in inventory])
            )
        )
        if inventory
        else None
    )
    local = {ghid: rid for ghid, rid in (existing.all() if existing else [])}
    return {
        "account_name": installation.account_name,
        "repositories": [
            {
                "github_repository_id": item["id"],
                "full_name": item.get("full_name"),
                "html_url": item.get("html_url"),
                "private": bool(item.get("private")),
                "default_branch": item.get("default_branch") or "main",
                "archived": bool(item.get("archived")),
                "repository_id": str(local[item["id"]])
                if item["id"] in local
                else None,
                "linked": local.get(item["id"]) in linked_ids
                if item["id"] in local
                else False,
            }
            for item in inventory
        ],
    }


@router.post("/{project_id}/github/import", status_code=status.HTTP_201_CREATED)
async def import_github_repositories(
    workspace_id: uuid.UUID,
    project_id: uuid.UUID,
    body: GitHubImport,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    member = await _membership(db, workspace_id, current_user.id)
    _admin(member)
    await _project(db, workspace_id, project_id)
    if len(set(body.repository_ids)) != len(body.repository_ids):
        raise HTTPException(status_code=422, detail="Repository IDs must be unique")
    installation = await _user_installation(db, current_user.id, body.installation_id)
    inventory = await _github_inventory(installation.installation_id)
    allowed = {item["id"]: item for item in inventory}
    if not set(body.repository_ids).issubset(allowed):
        raise ForbiddenError(
            "One or more repositories are outside the connected GitHub installation"
        )
    imported = []
    repositories_to_sync: list[Repository] = []
    for github_id in body.repository_ids:
        item = allowed[github_id]
        result = await db.execute(
            select(Repository).where(
                (Repository.github_repository_id == github_id)
                | (Repository.repo_url == item.get("html_url"))
            )
        )
        repo = result.scalar_one_or_none()
        if repo and repo.workspace_id not in (None, workspace_id):
            raise HTTPException(
                status_code=409,
                detail="A selected repository is already owned by another workspace",
            )
        if repo and repo.workspace_id is None and repo.user_id != current_user.id:
            raise HTTPException(
                status_code=409,
                detail="A selected repository cannot be moved into this workspace",
            )
        full_name = item.get("full_name")
        html_url = item.get("html_url")
        if not isinstance(full_name, str) or not isinstance(html_url, str):
            raise HTTPException(
                status_code=502, detail="GitHub returned incomplete repository metadata"
            )
        if repo is None:
            repo = Repository(
                user_id=current_user.id,
                name=full_name,
                repo_url=html_url,
                default_branch=item.get("default_branch") or "main",
                github_installation_id=installation.installation_id,
                github_repository_id=github_id,
                github_owner=_owner_login(item),
                github_archived=bool(item.get("archived")),
                is_private=bool(item.get("private")),
                workspace_id=workspace_id,
                sync_status="pending",
                auto_review_prs=True,
                auto_post_comments=True,
            )
            db.add(repo)
            await db.flush()
        else:
            repo.workspace_id = workspace_id
            repo.github_installation_id = installation.installation_id
            repo.github_repository_id = github_id
            repo.name, repo.repo_url = full_name, html_url
            repo.default_branch = item.get("default_branch") or "main"
            repo.github_owner = _owner_login(item)
            repo.github_archived, repo.is_private = (
                bool(item.get("archived")),
                bool(item.get("private")),
            )
        if repo.sync_status in {"pending", "failed"}:
            repositories_to_sync.append(repo)
        link_result = await db.execute(
            select(ProjectRepository.id).where(
                ProjectRepository.project_id == project_id,
                ProjectRepository.repository_id == repo.id,
            )
        )
        if link_result.scalar_one_or_none() is None:
            db.add(
                ProjectRepository(
                    project_id=project_id,
                    repository_id=repo.id,
                    linked_by=current_user.id,
                )
            )
            db.add(
                _audit(
                    current_user.id, "project.repository.import", "repository", repo.id
                )
            )
        imported.append(str(repo.id))
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Repository inventory changed during import; refresh and retry",
        ) from None
    from app.workers.repo_sync import sync_repository

    sync_queued = 0
    sync_failed = 0
    for repo in repositories_to_sync:
        try:
            sync_repository.delay(str(repo.id), str(current_user.id))
            sync_queued += 1
        except Exception as exc:
            logger.warning("Could not queue repository sync (%s)", type(exc).__name__)
            repo.sync_status = "failed"
            sync_failed += 1
    if sync_failed:
        await db.commit()
    await cache.invalidate_workspace(workspace_id)
    return {
        "imported": imported,
        "count": len(imported),
        "sync_queued": sync_queued,
        "sync_failed": sync_failed,
    }


@router.get("/{project_id}/requirements")
async def list_project_requirements(
    workspace_id: uuid.UUID,
    project_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await _membership(db, workspace_id, current_user.id)
    await _project(db, workspace_id, project_id)
    recent_ids = (
        select(Requirement.id)
        .where(Requirement.project_id == project_id)
        .order_by(Requirement.created_at.desc())
        .limit(200)
        .subquery()
    )
    result = await db.execute(
        select(Requirement, ProjectRequirementRepository.repository_id)
        .join(recent_ids, recent_ids.c.id == Requirement.id)
        .outerjoin(
            ProjectRequirementRepository,
            ProjectRequirementRepository.requirement_id == Requirement.id,
        )
        .order_by(Requirement.created_at.desc())
    )
    payload_by_id: dict[uuid.UUID, dict[str, Any]] = {}
    for req, repository_id in result.all():
        payload = payload_by_id.setdefault(
            req.id,
            {
                "id": str(req.id),
                "title": req.title,
                "text": req.text,
                "version_number": req.version_number,
                "repository_ids": [],
                "created_at": req.created_at.isoformat(),
            },
        )
        if repository_id:
            payload["repository_ids"].append(str(repository_id))
    return list(payload_by_id.values())


@router.post("/{project_id}/requirements", status_code=status.HTTP_201_CREATED)
async def create_project_requirement(
    workspace_id: uuid.UUID,
    project_id: uuid.UUID,
    body: RequirementCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    member = await _membership(db, workspace_id, current_user.id)
    _admin(member)
    project = await _project(db, workspace_id, project_id)
    if len(set(body.repository_ids)) != len(body.repository_ids):
        raise HTTPException(status_code=422, detail="Repository IDs must be unique")
    linked = await db.execute(
        select(ProjectRepository.repository_id)
        .join(Repository, Repository.id == ProjectRepository.repository_id)
        .where(
            ProjectRepository.project_id == project_id,
            Repository.workspace_id == workspace_id,
            ProjectRepository.repository_id.in_(body.repository_ids),
        )
    )
    linked_ids = set(linked.scalars().all())
    if linked_ids != set(body.repository_ids):
        raise HTTPException(
            status_code=422,
            detail="Every requirement repository must already be linked to this project",
        )
    requirement = Requirement(
        user_id=current_user.id,
        repository_id=body.repository_ids[0],
        project_id=project.id,
        workspace_id=workspace_id,
        title=body.title.strip(),
        text=body.text.strip(),
        version_number=1,
    )
    db.add(requirement)
    await db.flush()
    db.add(
        RequirementVersion(
            requirement_id=requirement.id,
            version_number=1,
            title=requirement.title,
            text=requirement.text,
        )
    )
    for repository_id in body.repository_ids:
        db.add(
            ProjectRequirementRepository(
                requirement_id=requirement.id, repository_id=repository_id
            )
        )
    db.add(_audit(current_user.id, "requirement.create", "requirement", requirement.id))
    await db.commit()
    await db.refresh(requirement)
    await cache.invalidate_workspace(workspace_id)
    return {
        "id": str(requirement.id),
        "title": requirement.title,
        "text": requirement.text,
        "version_number": requirement.version_number,
        "repository_ids": [str(i) for i in body.repository_ids],
        "created_at": requirement.created_at.isoformat(),
    }


@router.put("/{project_id}/requirements/{requirement_id}/repositories")
async def update_requirement_repositories(
    workspace_id: uuid.UUID,
    project_id: uuid.UUID,
    requirement_id: uuid.UUID,
    body: RequirementRepositoryUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    member = await _membership(db, workspace_id, current_user.id)
    _admin(member)
    await _project(db, workspace_id, project_id)
    requirement = await db.scalar(
        select(Requirement).where(
            Requirement.id == requirement_id,
            Requirement.project_id == project_id,
            Requirement.workspace_id == workspace_id,
        )
    )
    if requirement is None:
        raise NotFoundError("Project requirement not found")
    if len(set(body.repository_ids)) != len(body.repository_ids):
        raise HTTPException(status_code=422, detail="Repository IDs must be unique")
    linked = await db.execute(
        select(ProjectRepository.repository_id)
        .join(Repository, Repository.id == ProjectRepository.repository_id)
        .where(
            ProjectRepository.project_id == project_id,
            Repository.workspace_id == workspace_id,
            ProjectRepository.repository_id.in_(body.repository_ids),
        )
    )
    if set(linked.scalars().all()) != set(body.repository_ids):
        raise HTTPException(
            status_code=422,
            detail="Every mapped repository must already be linked to this project",
        )
    current = await db.execute(
        select(ProjectRequirementRepository).where(
            ProjectRequirementRepository.requirement_id == requirement_id
        )
    )
    current_links = {link.repository_id: link for link in current.scalars().all()}
    selected = set(body.repository_ids)
    for repository_id, link in current_links.items():
        if repository_id not in selected:
            await db.delete(link)
    for repository_id in selected - current_links.keys():
        db.add(
            ProjectRequirementRepository(
                requirement_id=requirement_id, repository_id=repository_id
            )
        )
    if requirement.repository_id not in selected:
        requirement.repository_id = body.repository_ids[0]
    db.add(
        _audit(
            current_user.id,
            "requirement.repositories.update",
            "requirement",
            requirement.id,
        )
    )
    await db.commit()
    await cache.invalidate_workspace(workspace_id)
    return {
        "requirement_id": str(requirement_id),
        "repository_ids": [str(i) for i in body.repository_ids],
    }


@router.get("/{project_id}/documents")
async def list_project_documents(
    workspace_id: uuid.UUID,
    project_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await _membership(db, workspace_id, current_user.id)
    await _project(db, workspace_id, project_id)
    rows = await db.execute(
        select(ProjectDocument)
        .where(ProjectDocument.project_id == project_id)
        .order_by(ProjectDocument.created_at.desc())
        .limit(200)
    )
    return [
        {
            "id": str(doc.id),
            "filename": doc.filename,
            "version_number": doc.version_number,
            "byte_size": doc.byte_size,
            "sha256": doc.sha256,
            "uploaded_by": doc.uploaded_by,
            "created_at": doc.created_at.isoformat(),
        }
        for doc in rows.scalars().all()
    ]


@router.post("/{project_id}/documents", status_code=status.HTTP_201_CREATED)
async def upload_project_document(
    workspace_id: uuid.UUID,
    project_id: uuid.UUID,
    files: list[UploadFile] | None = File(default=None),
    file: UploadFile | None = File(default=None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    member = await _membership(db, workspace_id, current_user.id)
    _admin(member)
    await _project(db, workspace_id, project_id)
    upload_files = [*(files or []), *([file] if file is not None else [])]
    if not upload_files:
        raise HTTPException(
            status_code=422, detail="Choose at least one source document"
        )
    if len(upload_files) > MAX_SOURCE_DOCUMENTS_PER_UPLOAD:
        raise HTTPException(
            status_code=413,
            detail=f"Upload at most {MAX_SOURCE_DOCUMENTS_PER_UPLOAD} documents at once",
        )

    uploaded_documents: list[ProjectDocument] = []
    failed: list[dict[str, str]] = []
    next_versions: dict[str, int] = {}
    allowed_content_types = {
        ".md": {
            "text/plain",
            "text/markdown",
            "text/x-markdown",
            "application/octet-stream",
        },
        ".txt": {"text/plain", "application/octet-stream"},
        ".pdf": {"application/pdf", "application/octet-stream"},
        ".docx": {
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "application/octet-stream",
        },
    }

    for upload in upload_files:
        raw_name = (upload.filename or "").replace("\\", "/").rsplit("/", 1)[-1]
        filename = unicodedata.normalize("NFC", raw_name).strip()
        try:
            if (
                not filename
                or len(filename) > 255
                or any(
                    unicodedata.category(char) in {"Cc", "Cf", "Cs"}
                    for char in filename
                )
            ):
                raise DocumentParseError("Use a valid document filename")

            suffix = (
                "." + filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
            )
            if suffix not in SUPPORTED_DOCUMENT_SUFFIXES:
                raise DocumentParseError(
                    "Use a .md, .txt, .pdf, or .docx source document"
                )
            if (
                upload.content_type
                and upload.content_type not in allowed_content_types[suffix]
            ):
                raise DocumentParseError(
                    "The uploaded file type does not match its filename"
                )

            raw = await upload.read(MAX_SOURCE_DOCUMENT_BYTES + 1)
            if not raw or len(raw) > MAX_SOURCE_DOCUMENT_BYTES:
                raise DocumentParseError(
                    "Each source document must be between 1 byte and 1 MiB"
                )
            content = await asyncio.to_thread(extract_source_text, filename, raw)
            filename_key = filename.casefold()
            if filename_key not in next_versions:
                latest = await db.scalar(
                    select(func.max(ProjectDocument.version_number)).where(
                        ProjectDocument.project_id == project_id,
                        ProjectDocument.filename_key == filename_key,
                    )
                )
                next_versions[filename_key] = (latest or 0) + 1

            document = ProjectDocument(
                project_id=project_id,
                uploaded_by=current_user.id,
                filename=filename,
                filename_key=filename_key,
                version_number=next_versions[filename_key],
                byte_size=len(raw),
                sha256=hashlib.sha256(raw).hexdigest(),
                content=content,
            )
            next_versions[filename_key] += 1
            db.add(document)
            try:
                await db.flush()
            except IntegrityError:
                await db.rollback()
                raise HTTPException(
                    status_code=409,
                    detail="Another version was uploaded at the same time; retry the upload",
                ) from None
            db.add(
                _audit(
                    current_user.id,
                    "project.document.upload",
                    "project_document",
                    document.id,
                )
            )
            uploaded_documents.append(document)
        except DocumentParseError as exc:
            failed.append(
                {"filename": filename or "(unnamed file)", "detail": str(exc)}
            )
        finally:
            await upload.close()

    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Another version was uploaded at the same time; retry the upload",
        ) from None
    uploaded = []
    for document in uploaded_documents:
        await db.refresh(document)
        uploaded.append(
            {
                "id": str(document.id),
                "filename": document.filename,
                "version_number": document.version_number,
                "byte_size": document.byte_size,
                "sha256": document.sha256,
                "uploaded_by": document.uploaded_by,
                "created_at": document.created_at.isoformat(),
            }
        )
    await cache.invalidate_workspace(workspace_id)
    return {"uploaded": uploaded, "failed": failed}


@router.get("/{project_id}/documents/{document_id}")
async def get_project_document(
    workspace_id: uuid.UUID,
    project_id: uuid.UUID,
    document_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await _membership(db, workspace_id, current_user.id)
    await _project(db, workspace_id, project_id)
    result = await db.execute(
        select(ProjectDocument).where(
            ProjectDocument.id == document_id, ProjectDocument.project_id == project_id
        )
    )
    document = result.scalar_one_or_none()
    if document is None:
        raise NotFoundError("Project document not found")
    db.add(
        _audit(
            current_user.id, "project.document.read", "project_document", document.id
        )
    )
    await db.commit()
    return {
        "id": str(document.id),
        "filename": document.filename,
        "version_number": document.version_number,
        "byte_size": document.byte_size,
        "sha256": document.sha256,
        "content": document.content,
        "uploaded_by": document.uploaded_by,
        "created_at": document.created_at.isoformat(),
    }


@router.delete(
    "/{project_id}/documents/{document_id}", status_code=status.HTTP_204_NO_CONTENT
)
async def delete_project_document(
    workspace_id: uuid.UUID,
    project_id: uuid.UUID,
    document_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    member = await _membership(db, workspace_id, current_user.id)
    _admin(member)
    await _project(db, workspace_id, project_id)
    document = await db.scalar(
        select(ProjectDocument).where(
            ProjectDocument.id == document_id,
            ProjectDocument.project_id == project_id,
        )
    )
    if document is None:
        raise NotFoundError("Project document not found")
    db.add(
        _audit(
            current_user.id,
            "project.document.delete",
            "project_document",
            document.id,
        )
    )
    await db.delete(document)
    await db.commit()
    await cache.invalidate_workspace(workspace_id)
