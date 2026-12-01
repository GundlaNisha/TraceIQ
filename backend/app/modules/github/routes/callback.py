import hashlib
import logging
import re
import secrets

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.cache import cache
from app.core.deps import get_current_user
from app.db.session import get_db
from app.modules.auth.models.user import User
from app.modules.github.models.installation import GithubInstallation
from app.modules.github.services.auth import (
    get_github_integration,
    get_installation_token,
)
from app.modules.repository.models.repo import Repository

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/github", tags=["github"])


async def _resolve_user_installation(
    db: AsyncSession, current_user_id: str
) -> GithubInstallation | None:
    """Helper to find or auto-link a GitHub installation for the user."""
    # 1. Direct match by user_id
    result = await db.execute(
        select(GithubInstallation)
        .where(GithubInstallation.user_id == current_user_id)
        .order_by(GithubInstallation.created_at.desc())
        .limit(1)
    )
    installation = result.scalar_one_or_none()
    if installation:
        return installation

    # 2. Check if user owns any repository with github_installation_id
    repo_res = await db.execute(
        select(Repository.github_installation_id)
        .where(
            Repository.user_id == current_user_id,
            Repository.github_installation_id.isnot(None),
        )
        .limit(1)
    )
    found_inst_id = repo_res.scalar_one_or_none()
    if found_inst_id:
        inst_res = await db.execute(
            select(GithubInstallation).where(
                GithubInstallation.installation_id == found_inst_id
            )
        )
        installation = inst_res.scalar_one_or_none()
        if installation and installation.user_id in (None, current_user_id):
            installation.user_id = current_user_id
            await db.commit()
            return installation

    return None


@router.get("/install-state")
async def create_install_state(
    current_user: User = Depends(get_current_user),
) -> dict[str, str]:
    """Create a short-lived, single-use state for the GitHub App install callback."""
    app_name = settings.github_app_name.strip()
    if not re.fullmatch(r"[A-Za-z0-9-]+", app_name):
        raise HTTPException(status_code=503, detail="GitHub App is not configured")

    state = secrets.token_urlsafe(32)
    state_key = hashlib.sha256(state.encode("utf-8")).hexdigest()
    saved = await cache.set(f"github:install-state:{state_key}", str(current_user.id), ttl=600)
    if not saved:
        raise HTTPException(status_code=503, detail="GitHub connection is temporarily unavailable")

    return {
        "url": f"https://github.com/apps/{app_name}/installations/new?state={state}"
    }


@router.get("/callback")
async def github_app_callback(
    installation_id: int = Query(..., ge=1),
    setup_action: str = Query(...),
    state: str = Query(..., min_length=32, max_length=128),
    db: AsyncSession = Depends(get_db),
):
    """
    Callback for GitHub App Installation.
    GitHub redirects here after a user installs or updates the app on their account.
    """
    if setup_action not in {"install", "update"}:
        raise HTTPException(status_code=400, detail="Unsupported GitHub installation action")

    state_key = hashlib.sha256(state.encode("utf-8")).hexdigest()
    user_id = await cache.pop(f"github:install-state:{state_key}")
    if not isinstance(user_id, str) or not user_id:
        raise HTTPException(status_code=400, detail="GitHub connection state is invalid or expired")

    try:
        integration = get_github_integration()
        jwt_token = integration.create_jwt()
    except Exception:
        logger.exception("Failed to authenticate the GitHub App")
        raise HTTPException(
            status_code=503, detail="GitHub connection is temporarily unavailable"
        ) from None

    account_name = "Unknown"
    async with httpx.AsyncClient(timeout=10.0) as client:
        response = await client.get(
            f"https://api.github.com/app/installations/{installation_id}",
            headers={
                "Authorization": f"Bearer {jwt_token}",
                "Accept": "application/vnd.github.v3+json",
                "X-GitHub-Api-Version": "2022-11-28",
            },
        )
        if response.status_code != 200:
            raise HTTPException(status_code=400, detail="GitHub installation could not be verified")
        data = response.json()
        account_name = data.get("account", {}).get("login", "Unknown")

    # Upsert GithubInstallation
    result = await db.execute(
        select(GithubInstallation).where(
            GithubInstallation.installation_id == installation_id
        )
    )
    installation = result.scalar_one_or_none()

    if installation:
        if installation.user_id and installation.user_id != user_id:
            raise HTTPException(status_code=409, detail="GitHub installation is linked to another account")
        installation.account_name = account_name
        installation.user_id = user_id
    else:
        installation = GithubInstallation(
            installation_id=installation_id, account_name=account_name, user_id=user_id
        )
        db.add(installation)

    # Sync repositories accessible by this installation
    try:
        token = get_installation_token(installation_id)
        async with httpx.AsyncClient(timeout=15.0) as client:
            repos_response = await client.get(
                "https://api.github.com/installation/repositories",
                headers={
                    "Authorization": f"Bearer {token}",
                    "Accept": "application/vnd.github.v3+json",
                    "X-GitHub-Api-Version": "2022-11-28",
                },
            )

            if repos_response.status_code == 200:
                repos_data = repos_response.json().get("repositories", [])
                for repo_data in repos_data:
                    repo_url = repo_data.get("html_url")
                    repo_name = repo_data.get("full_name")
                    default_branch = repo_data.get("default_branch", "main")
                    is_private = repo_data.get("private", False)

                    repo_result = await db.execute(
                        select(Repository).where(Repository.repo_url == repo_url)
                    )
                    existing_repo = repo_result.scalar_one_or_none()

                    if existing_repo and existing_repo.user_id == user_id:
                        existing_repo.github_installation_id = installation_id
                        existing_repo.is_private = is_private
                    elif existing_repo is None:
                        new_repo = Repository(
                            user_id=user_id,
                            name=repo_name,
                            repo_url=repo_url,
                            default_branch=default_branch,
                            github_installation_id=installation_id,
                            is_private=is_private,
                            sync_status="pending",
                            auto_review_prs=True,
                            auto_post_comments=True,
                        )
                        db.add(new_repo)
    except Exception as exc:
        logger.warning("Failed to auto-sync repositories after GitHub connection: %s", type(exc).__name__)

    await db.commit()

    from fastapi.responses import RedirectResponse

    return RedirectResponse(url=f"{settings.frontend_url}/repositories")


@router.get("/status")
async def get_github_status(
    current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
):
    installation = await _resolve_user_installation(db, current_user.id)

    if not installation:
        app_name = settings.github_app_name or "traceiq-official"
        return {
            "connected": False,
            "installation_id": None,
            "account_name": None,
            "settings_url": f"https://github.com/apps/{app_name}/installations/new",
        }

    return {
        "connected": True,
        "installation_id": installation.installation_id,
        "account_name": installation.account_name,
        "settings_url": f"https://github.com/settings/installations/{installation.installation_id}",
    }


@router.get("/available-repositories")
async def get_available_repositories(
    current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
):
    installation = await _resolve_user_installation(db, current_user.id)
    if not installation:
        return {"connected": False, "repositories": []}

    try:
        token = get_installation_token(installation.installation_id)
    except Exception as exc:
        logger.error(
            f"Failed to get token for installation {installation.installation_id}: {exc!s}"
        )
        return {
            "connected": True,
            "repositories": [],
            "error": "Failed to authenticate with GitHub App",
        }

    # Fetch accessible repos from GitHub
    async with httpx.AsyncClient(timeout=20) as client:
        response = await client.get(
            "https://api.github.com/installation/repositories?per_page=100",
            headers={
                "Authorization": f"Bearer {token}",
                "Accept": "application/vnd.github.v3+json",
                "X-GitHub-Api-Version": "2022-11-28",
            },
        )
        if response.status_code != 200:
            logger.error(
                f"GitHub API returned {response.status_code}: {response.text[:200]}"
            )
            return {"connected": True, "repositories": [], "error": "GitHub API error"}

        gh_data = response.json()
        gh_repos = gh_data.get("repositories", [])

    # Fetch imported repos for this user
    user_repos_res = await db.execute(
        select(Repository).where(Repository.user_id == current_user.id)
    )
    imported_urls = {
        r.repo_url.lower().rstrip("/") for r in user_repos_res.scalars().all()
    }

    repositories = []
    for r in gh_repos:
        html_url = r.get("html_url", "")
        is_imported = html_url.lower().rstrip("/") in imported_urls

        repositories.append(
            {
                "id": r.get("id"),
                "name": r.get("name"),
                "full_name": r.get("full_name"),
                "html_url": html_url,
                "private": r.get("private", False),
                "default_branch": r.get("default_branch", "main"),
                "description": r.get("description"),
                "is_imported": is_imported,
            }
        )

    return {
        "connected": True,
        "account_name": installation.account_name,
        "installation_id": installation.installation_id,
        "total_count": len(repositories),
        "settings_url": f"https://github.com/settings/installations/{installation.installation_id}",
        "repositories": repositories,
    }


@router.delete("/disconnect")
async def disconnect_github(
    current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
):
    installation = await _resolve_user_installation(db, current_user.id)

    if not installation:
        raise HTTPException(status_code=404, detail="GitHub not connected")

    await db.delete(installation)

    from sqlalchemy import update

    await db.execute(
        update(Repository)
        .where(Repository.github_installation_id == installation.installation_id)
        .values(github_installation_id=None)
    )

    await db.commit()
    return {"message": "Disconnected successfully"}
