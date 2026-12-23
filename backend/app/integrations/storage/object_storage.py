from __future__ import annotations

import asyncio
import shutil
from pathlib import Path, PurePosixPath
from urllib.parse import urlparse

import boto3
from botocore.config import Config

from app.core.config import settings


def _safe_storage_key(storage_key: str) -> str:
    normalized = storage_key.replace("\\", "/")
    parts = normalized.split("/")
    if (
        not normalized
        or normalized.startswith("/")
        or any(part in {"", ".", ".."} for part in parts)
    ):
        raise ValueError("Invalid repository snapshot key")
    return PurePosixPath(*parts).as_posix()


def _object_storage_configured() -> bool:
    values = (
        settings.object_storage_access_key_id,
        settings.object_storage_secret_access_key,
        settings.object_storage_bucket_name,
        settings.object_storage_endpoint_url,
        settings.object_storage_region,
    )
    if any(values) and not all(values):
        raise RuntimeError("Neon Object Storage configuration is incomplete")
    return all(values)


def _object_storage_client():
    endpoint = urlparse(settings.object_storage_endpoint_url)
    if endpoint.scheme != "https" or not endpoint.netloc:
        raise RuntimeError("Object storage endpoint must be an HTTPS URL")
    return boto3.client(
        "s3",
        endpoint_url=settings.object_storage_endpoint_url.rstrip("/"),
        aws_access_key_id=settings.object_storage_access_key_id,
        aws_secret_access_key=settings.object_storage_secret_access_key,
        region_name=settings.object_storage_region,
        config=Config(
            connect_timeout=5,
            read_timeout=60,
            retries={"max_attempts": 3, "mode": "standard"},
            s3={"addressing_style": "path"},
        ),
    )


def _local_target(storage_key: str) -> Path:
    root = Path(settings.snapshot_dir).resolve()
    target = (root / Path(*PurePosixPath(storage_key).parts)).resolve()
    if not target.is_relative_to(root):
        raise ValueError("Invalid repository snapshot key")
    return target


def _object_storage_health_client():
    endpoint = urlparse(settings.object_storage_endpoint_url)
    if endpoint.scheme != "https" or not endpoint.netloc:
        raise RuntimeError("Object storage endpoint must be an HTTPS URL")
    return boto3.client(
        "s3",
        endpoint_url=settings.object_storage_endpoint_url.rstrip("/"),
        aws_access_key_id=settings.object_storage_access_key_id,
        aws_secret_access_key=settings.object_storage_secret_access_key,
        region_name=settings.object_storage_region,
        config=Config(
            connect_timeout=2,
            read_timeout=3,
            retries={"max_attempts": 1},
            s3={"addressing_style": "path"},
        ),
    )


async def check_object_storage_health() -> str:
    """Return only a coarse status string for health reporting.

    Never exposes the endpoint, bucket, credentials, or upstream errors.
    """
    try:
        configured = _object_storage_configured()
    except Exception:
        return "unhealthy"
    if configured:

        def _head_bucket() -> None:
            _object_storage_health_client().head_bucket(
                Bucket=settings.object_storage_bucket_name
            )

        try:
            await asyncio.wait_for(asyncio.to_thread(_head_bucket), timeout=3.0)
            return "healthy"
        except Exception:
            return "unhealthy"
    if settings.allow_local_snapshot_storage:
        return "healthy" if Path(settings.snapshot_dir).is_dir() else "unhealthy"
    return "not_configured"


async def upload_tarball(file_path: str, destination_key: str) -> str:
    """Store a repository snapshot in Neon Object Storage or an allowed local directory."""
    key = _safe_storage_key(destination_key)

    def _upload() -> None:
        if _object_storage_configured():
            _object_storage_client().upload_file(
                file_path,
                settings.object_storage_bucket_name,
                key,
                ExtraArgs={"ContentType": "application/gzip"},
            )
            return

        if (
            settings.environment.lower() == "production"
            and not settings.allow_local_snapshot_storage
        ):
            raise RuntimeError("Neon Object Storage must be configured in production")
        final_path = _local_target(key)
        final_path.parent.mkdir(parents=True, exist_ok=True)
        shutil.move(file_path, final_path)

    await asyncio.to_thread(_upload)
    return key


async def download_tarball(storage_key: str, destination_path: str) -> str:
    """Download a snapshot to a worker-local temporary path for indexing."""
    key = _safe_storage_key(storage_key)

    def _download() -> None:
        target = Path(destination_path)
        target.parent.mkdir(parents=True, exist_ok=True)
        if _object_storage_configured():
            _object_storage_client().download_file(
                settings.object_storage_bucket_name, key, str(target)
            )
            return

        if (
            settings.environment.lower() == "production"
            and not settings.allow_local_snapshot_storage
        ):
            raise RuntimeError("Neon Object Storage must be configured in production")
        source = _local_target(key)
        if not source.is_file():
            raise FileNotFoundError("Repository snapshot is missing from local storage")
        shutil.copyfile(source, target)

    await asyncio.to_thread(_download)
    return destination_path
