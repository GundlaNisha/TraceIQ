import uuid
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import AsyncSessionLocal
from app.modules.indexing.models.index_models import CodeChunk, CodeSymbol, RepositoryFile
from app.modules.retrieval.services.semantic import hybrid_code_search
from app.modules.usage.services.recorder import UsageContext


async def search_code_symbols_fn(
    repository_id: str | None,
    query: str,
    limit: int = 15,
    db: AsyncSession | None = None,
) -> list[dict[str, Any]]:
    """Search AST symbols (classes, functions, methods) by name in the indexed codebase."""
    if not repository_id:
        return []
    try:
        repo_uuid = uuid.UUID(repository_id)
    except ValueError:
        return []

    stmt = (
        select(CodeSymbol, RepositoryFile)
        .join(RepositoryFile, CodeSymbol.file_id == RepositoryFile.id)
        .where(RepositoryFile.repository_id == repo_uuid)
        .where(CodeSymbol.symbol_name.ilike(f"%{query}%"))
        .limit(limit)
    )

    if db is None:
        async with AsyncSessionLocal() as session:
            result = await session.execute(stmt)
            rows = result.all()
    else:
        result = await db.execute(stmt)
        rows = result.all()

    symbols = []
    for sym, file in rows:
        symbols.append({
            "symbol_name": sym.symbol_name,
            "symbol_type": sym.symbol_type,
            "file_path": file.file_path,
            "start_line": sym.start_line,
            "end_line": sym.end_line,
        })
    return symbols


async def semantic_code_search_fn(
    repository_id: str | None,
    query: str,
    top_k: int = 8,
    db: AsyncSession | None = None,
    usage_context: UsageContext | None = None,
) -> list[dict[str, Any]]:
    """Perform hybrid vector + keyword semantic search across indexed code chunks."""
    if not repository_id:
        return []
    try:
        repo_uuid = uuid.UUID(repository_id)
    except ValueError:
        return []

    if db is None:
        async with AsyncSessionLocal() as session:
            results = await hybrid_code_search(
                session,
                query,
                repo_uuid,
                top_k=top_k,
                usage_context=usage_context,
            )
    else:
        results = await hybrid_code_search(
            db,
            query,
            repo_uuid,
            top_k=top_k,
            usage_context=usage_context,
        )
    return results


async def read_source_file_snippet_fn(
    repository_id: str,
    file_path: str,
    start_line: int | None = None,
    end_line: int | None = None,
    db: AsyncSession | None = None,
) -> dict[str, Any]:
    """Retrieve code content for a specific file and optional line range from indexed chunks."""
    try:
        repo_uuid = uuid.UUID(repository_id)
    except ValueError:
        return {"error": "Invalid repository ID"}

    stmt = (
        select(CodeChunk)
        .join(RepositoryFile, CodeChunk.file_id == RepositoryFile.id)
        .where(
            RepositoryFile.repository_id == repo_uuid,
            RepositoryFile.file_path == file_path,
        )
        .order_by(CodeChunk.start_line.asc())
    )

    if db is None:
        async with AsyncSessionLocal() as session:
            result = await session.execute(stmt)
            chunks = result.scalars().all()
    else:
        result = await db.execute(stmt)
        chunks = result.scalars().all()

    if not chunks:
        return {
            "file_path": file_path,
            "snippet": f"# File {file_path} not found in repository index",
            "lines": [start_line or 1, end_line or 1],
        }

    # Combine chunk texts covering the requested line range
    selected_texts = []
    actual_start = start_line or chunks[0].start_line
    actual_end = end_line or chunks[-1].end_line

    for chunk in chunks:
        if start_line and end_line:
            # Check overlap
            if chunk.end_line >= start_line and chunk.start_line <= end_line:
                selected_texts.append(chunk.chunk_text)
        else:
            selected_texts.append(chunk.chunk_text)

    combined = "\n".join(selected_texts) if selected_texts else chunks[0].chunk_text
    return {
        "file_path": file_path,
        "start_line": actual_start,
        "end_line": actual_end,
        "snippet": combined[:4000],  # safeguard payload size
    }


async def list_repository_files_fn(
    repository_id: str | None,
    limit: int = 80,
    db: AsyncSession | None = None,
) -> list[str]:
    """List indexed file paths for a repository."""
    if not repository_id:
        return []
    try:
        repo_uuid = uuid.UUID(repository_id)
    except ValueError:
        return []

    stmt = (
        select(RepositoryFile.file_path)
        .where(RepositoryFile.repository_id == repo_uuid)
        .order_by(RepositoryFile.file_path.asc())
        .limit(limit)
    )
    if db is None:
        async with AsyncSessionLocal() as session:
            return list((await session.execute(stmt)).scalars().all())
    return list((await db.execute(stmt)).scalars().all())


_OVERVIEW_PRIORITY_FILES = (
    "README.md",
    "readme.md",
    "HOW_IT_WORKS.md",
    "package.json",
    "pyproject.toml",
)


async def read_repo_overview_fn(
    repository_id: str,
    known_files: list[str] | None = None,
    db: AsyncSession | None = None,
) -> list[dict[str, Any]]:
    """Read README / overview / manifest files from the indexed repository."""
    files = known_files if known_files is not None else await list_repository_files_fn(repository_id, db=db)
    if not files:
        return []

    lower_map = {f.lower(): f for f in files}
    targets: list[str] = []
    for candidate in _OVERVIEW_PRIORITY_FILES:
        match = lower_map.get(candidate.lower())
        if match and match not in targets:
            targets.append(match)
        if len(targets) >= 2:
            break

    snippets: list[dict[str, Any]] = []
    for path in targets:
        res = await read_source_file_snippet_fn(repository_id, path, db=db)
        if res.get("snippet") and not str(res["snippet"]).startswith("# File "):
            snippets.append(res)
    return snippets


async def read_mentioned_files_fn(
    repository_id: str,
    query_text: str,
    known_files: list[str] | None = None,
    max_files: int = 3,
    db: AsyncSession | None = None,
) -> list[dict[str, Any]]:
    """Read full snippets for any indexed file paths (or basenames) mentioned in query_text."""
    if not query_text or not repository_id:
        return []
    files = known_files if known_files is not None else await list_repository_files_fn(repository_id, db=db)
    if not files:
        return []

    lower_query = query_text.lower()
    matched: list[str] = []
    for fpath in files:
        fname = fpath.rsplit("/", 1)[-1].lower()
        if fpath.lower() in lower_query or (len(fname) >= 4 and fname in lower_query):
            matched.append(fpath)
            if len(matched) >= max_files:
                break

    snippets: list[dict[str, Any]] = []
    for path in matched:
        res = await read_source_file_snippet_fn(repository_id, path, db=db)
        if res.get("snippet") and not str(res["snippet"]).startswith("# File "):
            snippets.append(res)
    return snippets
