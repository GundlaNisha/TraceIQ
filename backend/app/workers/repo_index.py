import hashlib
import logging
import os
import tarfile
import tempfile
import time
import uuid

from sqlalchemy import delete, or_, select, text, update

from app.core.redaction import is_sensitive_path, redact_sensitive_text
from app.db.session import get_worker_session
from app.integrations.storage.object_storage import download_tarball
from app.workers.celery_app import celery_app
from app.workers.runner import run_async
from app.modules.indexing.models.index_models import (
    CodeChunk,
    CodeDependency,
    CodeEmbedding,
    CodeSymbol,
    RepositoryFile,
)
from app.modules.indexing.services.chunker import chunk_file
from app.modules.indexing.services.embedder import async_embed_chunks_batched
from app.modules.indexing.services.parsers import parse_file_symbols_and_imports
from app.modules.repository.models.repo import Repository, RepositorySnapshot
from app.modules.usage.services.recorder import UsageContext

logger = logging.getLogger(__name__)

# File extensions we index
INDEXABLE_EXTENSIONS = {
    ".py",
    ".js",
    ".jsx",
    ".ts",
    ".tsx",
    ".go",
    ".rs",
    ".java",
    ".kt",
    ".cpp",
    ".cc",
    ".c",
    ".h",
    ".hpp",
    ".cs",
    ".html",
    ".css",
    ".sql",
    ".json",
    ".yaml",
    ".yml",
    ".md",
}

# Specific lockfiles and minified patterns to ignore
IGNORED_FILE_PATTERNS = {
    "package-lock.json",
    "pnpm-lock.yaml",
    "yarn.lock",
    "uv.lock",
    "poetry.lock",
    "cargo.lock",
    "go.sum",
    "composer.lock",
}

# Directories to skip during indexing walk
IGNORED_DIRS = {
    "node_modules",
    ".git",
    "dist",
    "build",
    "__pycache__",
    "venv",
    ".venv",
    ".next",
    ".tox",
    ".mypy_cache",
    ".pytest_cache",
    ".turbo",
    ".coverage",
    ".cache",
    "vendor",
}

BULK_BATCH_SIZE = 500
MAX_INDEX_FILES = 10_000
MAX_INDEX_FILE_BYTES = 2 * 1024 * 1024


from app.core.config import settings
from app.workers.dlq import TRANSIENT_WORKER_EXCEPTIONS


@celery_app.task(
    bind=True,
    name="app.workers.repo_index.index_repository",
    autoretry_for=TRANSIENT_WORKER_EXCEPTIONS,
    retry_backoff=True,
    retry_backoff_max=120,
    retry_jitter=True,
    max_retries=settings.celery_task_max_retries,
)
def index_repository(self, repository_id: str, snapshot_id: str):
    """Celery background worker entrypoint"""
    is_final_attempt = (self.request.retries or 0) >= (self.max_retries or 0)
    run_async(
        _async_index_repository,
        repository_id,
        snapshot_id,
        is_final_attempt=is_final_attempt,
    )


async def _async_index_repository(
    repository_id: str, snapshot_id: str, *, is_final_attempt: bool = True
):
    start_time = time.perf_counter()
    async with get_worker_session() as session:
        repo_uuid = uuid.UUID(repository_id)
        snap_uuid = uuid.UUID(snapshot_id)

        # Serialize repository indexing across workers. A session-level lock
        # survives transaction commits and is released in the finally block
        # (and also when the NullPool worker session closes).
        advisory_lock_key = repo_uuid.int & ((1 << 63) - 1)
        await session.execute(
            text("SELECT pg_advisory_lock(:lock_key)"),
            {"lock_key": advisory_lock_key},
        )
        try:
            await _index_repository_locked(
                session, repository_id, snapshot_id, repo_uuid, snap_uuid, start_time
            )
        except Exception as exc:
            should_retry = (
                not settings.is_celery_eager
                and not is_final_attempt
                and isinstance(exc, TRANSIENT_WORKER_EXCEPTIONS)
            )
            await session.rollback()
            if not should_retry:
                try:
                    await session.execute(
                        update(Repository)
                        .where(Repository.id == repo_uuid)
                        .values(sync_status="failed")
                    )
                    await session.commit()
                except Exception as inner_exc:
                    logger.error(
                        "Failed to mark repository %s sync_status=failed (%s).",
                        repository_id,
                        type(inner_exc).__name__,
                    )
            raise
        finally:
            try:
                await session.execute(
                    text("SELECT pg_advisory_unlock(:lock_key)"),
                    {"lock_key": advisory_lock_key},
                )
            except Exception:
                pass


async def _index_repository_locked(
    session,
    repository_id: str,
    snapshot_id: str,
    repo_uuid: uuid.UUID,
    snap_uuid: uuid.UUID,
    start_time: float,
):
    if True:  # noqa: SIM102 — preserves original inner block indentation cleanly

        # 1. Fetch snapshot tarball info
        result = await session.execute(
            select(RepositorySnapshot).where(RepositorySnapshot.id == snap_uuid)
        )
        snapshot = result.scalar_one_or_none()
        if not snapshot:
            logger.error(f"Snapshot {snapshot_id} not found — aborting index.")
            return

        repo_result = await session.execute(
            select(Repository).where(Repository.id == repo_uuid)
        )
        repository = repo_result.scalar_one_or_none()
        usage_context = UsageContext(
            service="repo_indexing",
            operation="embedding",
            workspace_id=repository.workspace_id if repository else None,
            user_id=repository.user_id if repository else None,
            repository_id=repo_uuid,
            source_type="repository",
            source_id=str(repo_uuid),
            call_id=f"{snap_uuid}:embedding",
            session=session,
        )

        # Update status to syncing
        await session.execute(
            update(Repository)
            .where(Repository.id == repo_uuid)
            .values(sync_status="syncing")
        )
        await session.commit()

        # 2. Extract tarball in memory/tempdir
        with tempfile.TemporaryDirectory() as tmpdir:
            tar_path = os.path.join(tmpdir, "repository-snapshot.tar.gz")
            try:
                await download_tarball(snapshot.storage_key, tar_path)
            except Exception as exc:
                logger.error(
                    "Could not retrieve snapshot %s (%s)",
                    snap_uuid,
                    type(exc).__name__,
                )
                await session.execute(
                    update(Repository)
                    .where(Repository.id == repo_uuid)
                    .values(sync_status="failed")
                )
                await session.commit()
                return
            try:
                with tarfile.open(tar_path, "r:gz") as tar:
                    tar.extractall(path=tmpdir, filter="data")
            except tarfile.TarError as exc:
                logger.error(f"Failed to extract tarball {tar_path}: {exc}")
                await session.execute(
                    update(Repository)
                    .where(Repository.id == repo_uuid)
                    .values(sync_status="failed")
                )
                await session.commit()
                return

            # 3. Discover & Parse all code files in memory
            # If the tarball has a single top-level directory wrapper, walk inside it so rel_path is clean
            walk_root = tmpdir
            subitems = [os.path.join(tmpdir, x) for x in os.listdir(tmpdir)]
            if len(subitems) == 1 and os.path.isdir(subitems[0]):
                walk_root = subitems[0]

            discovered_files: list[tuple[str, str, str]] = []  # (rel_path, ext, source)
            for root, dirs, files in os.walk(walk_root):
                dirs[:] = [d for d in dirs if d not in IGNORED_DIRS]
                for file in files:
                    file_lower = file.lower()
                    if file_lower in IGNORED_FILE_PATTERNS or file_lower.endswith(
                        (".min.js", ".min.css", ".bundle.js", ".map")
                    ):
                        continue

                    ext = os.path.splitext(file)[1].lower()
                    if ext not in INDEXABLE_EXTENSIONS:
                        continue
                    full_path = os.path.join(root, file)
                    rel_path = os.path.relpath(full_path, walk_root)
                    if is_sensitive_path(rel_path) or os.path.islink(full_path):
                        continue
                    try:
                        if os.path.getsize(full_path) > MAX_INDEX_FILE_BYTES:
                            continue
                        with open(
                            full_path, "r", encoding="utf-8", errors="replace"
                        ) as f:
                            source = redact_sensitive_text(f.read())
                        discovered_files.append((rel_path, ext, source))
                        if len(discovered_files) >= MAX_INDEX_FILES:
                            logger.warning(
                                "Index file limit reached for repository %s",
                                repository_id,
                            )
                            break
                    except (OSError, PermissionError) as exc:
                        logger.warning(
                            "Could not read repository file %s (%s)",
                            rel_path,
                            type(exc).__name__,
                        )
                if len(discovered_files) >= MAX_INDEX_FILES:
                    break

            logger.info(
                f"Discovered {len(discovered_files)} indexable files in repo {repository_id}"
            )

            # Reuse index rows and vectors for files whose redacted content is
            # unchanged. The first sync after this migration populates hashes.
            existing_res = await session.execute(
                select(RepositoryFile).where(RepositoryFile.repository_id == repo_uuid)
            )
            existing_files = existing_res.scalars().all()
            existing_by_path = {record.file_path: record for record in existing_files}
            discovered_paths = {rel_path for rel_path, _, _ in discovered_files}
            file_records: list[tuple[str, RepositoryFile]] = []
            files_to_parse: list[tuple[str, str, str]] = []
            file_id_map: dict[str, uuid.UUID] = {}
            deleted_paths = set(existing_by_path) - discovered_paths
            changed_or_deleted_paths = set(deleted_paths)

            for rel_path, ext, source in discovered_files:
                content_hash = hashlib.sha256(source.encode("utf-8")).hexdigest()
                existing = existing_by_path.get(rel_path)
                if existing and existing.content_hash == content_hash:
                    existing.snapshot_id = snap_uuid
                    existing.language = ext.strip(".")
                    file_id_map[rel_path] = existing.id
                    continue

                changed_or_deleted_paths.add(rel_path)
                record = RepositoryFile(
                    repository_id=repo_uuid,
                    snapshot_id=snap_uuid,
                    file_path=rel_path,
                    language=ext.strip("."),
                    content_hash=content_hash,
                )
                file_records.append((rel_path, record))
                files_to_parse.append((rel_path, ext, source))

            session.add_all(record for _, record in file_records)
            await session.flush()
            file_id_map.update(
                {rel_path: record.id for rel_path, record in file_records}
            )

            unchanged_count = len(discovered_files) - len(files_to_parse)
            logger.info(
                "Repository %s indexing %s changed files and reusing %s unchanged files",
                repository_id,
                len(files_to_parse),
                unchanged_count,
            )

            # 5. Extract symbols, dependencies, and chunks
            symbol_records: list[CodeSymbol] = []
            dependency_records: list[CodeDependency] = []
            all_chunks_metadata: list[
                tuple[uuid.UUID, dict]
            ] = []  # (file_id, chunk_dict)
            all_chunk_texts: list[str] = []

            for rel_path, ext, source in files_to_parse:
                file_id = file_id_map.get(rel_path)
                if not file_id:
                    continue

                symbols, raw_imports = parse_file_symbols_and_imports(rel_path, source)

                # Add symbols
                for sym in symbols:
                    symbol_records.append(
                        CodeSymbol(
                            file_id=file_id,
                            symbol_name=sym["name"],
                            symbol_type=sym["type"],
                            line_start=sym["line_start"],
                            line_end=sym["line_end"],
                        )
                    )

                # Add dependencies
                for imp in raw_imports:
                    dependency_records.append(
                        CodeDependency(
                            repository_id=repo_uuid,
                            source_file=rel_path,
                            target_file=imp,
                        )
                    )

                # AST-Aware Chunking with hierarchical context breadcrumbs
                chunks = chunk_file(source, symbols, file_path=rel_path)
                for c in chunks:
                    all_chunks_metadata.append((file_id, c))
                    all_chunk_texts.append(c["text"])

            # Replace graph edges only for changed/deleted source files.
            # Edges from unchanged files remain valid and avoid reparsing them.
            if changed_or_deleted_paths:
                await session.execute(
                    delete(CodeDependency).where(
                        CodeDependency.repository_id == repo_uuid,
                        or_(
                            CodeDependency.source_file.in_(changed_or_deleted_paths),
                            CodeDependency.target_file.in_(deleted_paths),
                        ),
                    )
                )

            # 6. Bulk Insert Symbols and Dependencies
            if symbol_records:
                for i in range(0, len(symbol_records), BULK_BATCH_SIZE):
                    session.add_all(symbol_records[i : i + BULK_BATCH_SIZE])
                await session.flush()

            if dependency_records:
                for i in range(0, len(dependency_records), BULK_BATCH_SIZE):
                    session.add_all(dependency_records[i : i + BULK_BATCH_SIZE])
                await session.flush()

            logger.info(
                f"Parsed {len(symbol_records)} symbols and {len(dependency_records)} dependencies"
            )

            # 7. Batched Vector Tensor Embedding
            if all_chunk_texts:
                logger.info(
                    f"Generating vector embeddings for {len(all_chunk_texts)} chunks..."
                )
                embeddings = await async_embed_chunks_batched(
                    all_chunk_texts,
                    batch_size=64,
                    usage_context=usage_context,
                )

                # 8. Bulk Insert Chunks and Embeddings
                chunk_records: list[CodeChunk] = []
                for file_id, chunk_data in all_chunks_metadata:
                    chunk_records.append(
                        CodeChunk(
                            file_id=file_id,
                            repository_id=repo_uuid,
                            chunk_text=chunk_data["text"],
                            token_count=chunk_data["token_count"],
                            line_start=chunk_data["line_start"],
                            line_end=chunk_data["line_end"],
                        )
                    )

                session.add_all(chunk_records)
                await session.flush()

                # Pair embeddings with chunk IDs
                embedding_records: list[CodeEmbedding] = []
                for i, chunk_rec in enumerate(chunk_records):
                    embedding_records.append(
                        CodeEmbedding(
                            chunk_id=chunk_rec.id,
                            embedding=embeddings[i],
                        )
                    )

                for i in range(0, len(embedding_records), BULK_BATCH_SIZE):
                    session.add_all(embedding_records[i : i + BULK_BATCH_SIZE])
                await session.flush()

        # Atomically replace obsolete files after new rows are ready. Database
        # cascades remove old symbols/chunks/embeddings while unchanged ones stay.
        current_file_ids = list(file_id_map.values())
        stale_files = delete(RepositoryFile).where(
            RepositoryFile.repository_id == repo_uuid
        )
        if current_file_ids:
            stale_files = stale_files.where(~RepositoryFile.id.in_(current_file_ids))
        await session.execute(stale_files)

        # 9. Mark completed & commit
        await session.execute(
            update(Repository)
            .where(Repository.id == repo_uuid)
            .values(sync_status="completed")
        )
        await session.commit()

        elapsed = time.perf_counter() - start_time
        logger.info(
            f"⚡ Repository {repository_id} indexed in {elapsed:.2f}s "
            f"({len(discovered_files)} files, {unchanged_count} reused, {len(symbol_records)} parsed symbols, "
            f"{len(all_chunk_texts)} chunks, {len(dependency_records)} dependencies)."
        )
