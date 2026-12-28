import os
import ipaddress
import shutil
import socket
import tarfile
import tempfile
import uuid
from urllib.parse import urlparse

import git
from celery.utils.log import get_task_logger
from sqlalchemy import select, update

from app.db.session import get_worker_session
from app.integrations.storage.object_storage import upload_tarball
from app.modules.repository.models.repo import (
    Repository,
    RepositorySnapshot,
    SyncStatus,
)
from app.core.config import settings
from app.workers.celery_app import celery_app
from app.workers.dlq import TRANSIENT_WORKER_EXCEPTIONS
from app.workers.runner import run_async

logger = get_task_logger(__name__)


def _ip_is_private(ip: str) -> bool:
    """Return True if ip resolves to a blocked private/reserved range."""
    try:
        address = ipaddress.ip_address(ip)
        return not address.is_global
    except ValueError:
        return True


def validate_url(repo_url: str) -> None:
    """Validate that repo_url is a public GitHub/GitLab HTTPS URL (SSRF guard)."""
    parsed = urlparse(repo_url)
    if parsed.scheme != "https":
        raise ValueError("Only HTTPS URLs are allowed.")
    if parsed.username or parsed.password or parsed.port not in (None, 443):
        raise ValueError("Repository URL credentials and custom ports are not allowed.")
    if parsed.hostname not in ("github.com", "gitlab.com"):
        raise ValueError("Only github.com and gitlab.com are allowed.")
    path_parts = parsed.path.strip("/").removesuffix(".git").split("/")
    if len(path_parts) != 2 or not all(path_parts):
        raise ValueError("Repository URL must identify an owner and repository.")
    try:
        addresses = {
            result[4][0]
            for result in socket.getaddrinfo(
                parsed.hostname, 443, type=socket.SOCK_STREAM
            )
        }
    except socket.gaierror as exc:
        raise ValueError(
            f"Unable to resolve hostname '{parsed.hostname}': {exc}"
        ) from exc
    if not addresses or any(_ip_is_private(ip) for ip in addresses):
        raise ValueError("SSRF protection: hostname resolved to a non-public IP.")


async def _get_repo(repo_id: str) -> Repository:
    async with get_worker_session() as session:
        repo = await session.get(Repository, uuid.UUID(repo_id))
        if not repo:
            raise ValueError("Repo not found")
        return repo


async def _update_status(repo_id: str, status: SyncStatus):
    async with get_worker_session() as session:
        await session.execute(
            update(Repository)
            .where(Repository.id == uuid.UUID(repo_id))
            .values(sync_status=status)
        )
        await session.commit()
        try:
            from app.core.cache import cache

            await cache.delete_pattern(f"repo:{repo_id}:detail*")
        except Exception:
            pass


async def _create_snapshot(
    repo_id: str, storage_key: str, commit_sha: str
) -> uuid.UUID:
    async with get_worker_session() as session:
        snap = RepositorySnapshot(
            repository_id=uuid.UUID(repo_id),
            storage_key=storage_key,
            commit_sha=commit_sha,
        )
        session.add(snap)
        await session.commit()
        await session.refresh(snap)
        return snap.id


async def _process_sync(repository_id: str):
    from app.modules.github.services.auth import get_installation_token

    await _update_status(repository_id, SyncStatus.syncing)
    repo = await _get_repo(repository_id)
    repo_url = repo.repo_url

    validate_url(repo_url)

    # Inject token for GitHub App installed repos.
    # The token is embedded in the URL for git-clone auth but MUST NOT be logged.
    token = None
    if repo.github_installation_id:
        try:
            token = get_installation_token(repo.github_installation_id)
        except Exception:
            token = None

    if not token:
        from app.modules.github.models.installation import GithubInstallation
        from app.modules.github.services.auth import get_installation_id_for_repo

        # Try matching repo name first
        parsed_path = urlparse(repo_url).path.strip("/").removesuffix(".git")
        inst_id = get_installation_id_for_repo(parsed_path)
        if inst_id:
            try:
                token = get_installation_token(inst_id)
            except Exception:
                token = None

        if not token and repo.user_id:
            async with get_worker_session() as user_sess:
                u_inst = await user_sess.execute(
                    select(GithubInstallation).where(
                        GithubInstallation.user_id == repo.user_id
                    )
                )
                inst_obj = u_inst.scalar_one_or_none()
                if inst_obj:
                    try:
                        token = get_installation_token(inst_obj.installation_id)
                    except Exception:
                        token = None

    if token and repo_url.startswith("https://"):
        repo_url = repo_url.replace("https://", f"https://x-access-token:{token}@")

    with tempfile.TemporaryDirectory() as temp_dir:
        git_repo = git.Repo.clone_from(repo_url, temp_dir, depth=1)
        commit_sha = git_repo.head.commit.hexsha

        # Remove .git folder
        git_dir = os.path.join(temp_dir, ".git")
        if os.path.exists(git_dir):
            shutil.rmtree(git_dir)

        # Create unique temp tarball to prevent collisions across concurrent syncs
        fd, tar_path = tempfile.mkstemp(
            prefix=f"traceiq-{repository_id}-", suffix=".tar.gz"
        )
        os.close(fd)
        try:
            with tarfile.open(tar_path, "w:gz") as tar:
                tar.add(temp_dir, arcname=os.path.basename(temp_dir))
            storage_key = f"repositories/{repository_id}/{commit_sha}.tar.gz"
            await upload_tarball(tar_path, storage_key)
            snap_id = await _create_snapshot(repository_id, storage_key, commit_sha)
            # Chain repository indexing so code symbols, AST chunks, and embeddings are populated
            from app.workers.repo_index import index_repository

            index_repository.delay(repository_id, str(snap_id))
        finally:
            if os.path.exists(tar_path):
                os.remove(tar_path)


async def _safe_process_sync(
    repository_id: str, *, is_final_attempt: bool = True
) -> None:
    try:
        await _process_sync(repository_id)
    except TRANSIENT_WORKER_EXCEPTIONS as e:
        if not settings.is_celery_eager and not is_final_attempt:
            logger.warning(
                "Transient sync error for repo %s (%s); will retry.",
                repository_id,
                type(e).__name__,
            )
            raise
        logger.error("Sync failed for repo %s: %s", repository_id, type(e).__name__)
        await _update_status(repository_id, SyncStatus.failed)
        if not settings.is_celery_eager:
            raise
    except Exception as e:
        logger.error("Sync failed for repo %s: %s", repository_id, type(e).__name__)
        await _update_status(repository_id, SyncStatus.failed)
        if not settings.is_celery_eager:
            raise


@celery_app.task(
    bind=True,
    name="app.workers.repo_sync.sync_repository",
    autoretry_for=TRANSIENT_WORKER_EXCEPTIONS,
    retry_backoff=True,
    retry_backoff_max=60,
    retry_jitter=True,
    max_retries=settings.celery_task_max_retries,
)
def sync_repository(self, repository_id: str, user_id: str) -> None:
    is_final_attempt = (self.request.retries or 0) >= (self.max_retries or 0)
    run_async(_safe_process_sync, repository_id, is_final_attempt=is_final_attempt)
