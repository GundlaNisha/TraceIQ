"""Database session management with bounded pooling and PgBouncer-safe timeouts."""

from __future__ import annotations

from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from typing import Any
from weakref import WeakKeyDictionary

from sqlalchemy import event
from sqlalchemy.engine import Engine
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.orm import Session
from sqlalchemy.pool import NullPool

from app.core.config import settings

_ENGINE_STATEMENT_TIMEOUTS: WeakKeyDictionary[Engine, int] = WeakKeyDictionary()


def _is_sqlite(url: str) -> bool:
    return url.startswith("sqlite")


def _engine_kwargs(url: str, *, use_null_pool: bool = False) -> dict[str, Any]:
    kwargs: dict[str, Any] = {"echo": False}
    if use_null_pool:
        kwargs["poolclass"] = NullPool
        return kwargs
    if not _is_sqlite(url):
        kwargs.update(
            {
                "pool_pre_ping": True,
                "pool_size": settings.db_pool_size,
                "max_overflow": settings.db_max_overflow,
                "pool_timeout": settings.db_pool_timeout,
                "pool_recycle": settings.db_pool_recycle,
            }
        )
    return kwargs


def _attach_statement_timeout(async_engine: AsyncEngine, timeout_ms: int) -> None:
    if timeout_ms > 0:
        _ENGINE_STATEMENT_TIMEOUTS[async_engine.sync_engine] = int(timeout_ms)


@event.listens_for(Session, "after_begin")
def _apply_local_statement_timeout(session: Session, transaction: Any, connection: Any) -> None:
    """Apply transaction-local statement_timeout safely across asyncpg, psycopg, and PgBouncer."""
    if connection.dialect.name != "postgresql":
        return
    timeout_ms = _ENGINE_STATEMENT_TIMEOUTS.get(connection.engine)
    if isinstance(timeout_ms, int) and timeout_ms > 0:
        # Strict int interpolation — never accepts external input.
        connection.exec_driver_sql(f"SET LOCAL statement_timeout = {timeout_ms}")


engine = create_async_engine(
    settings.database_url,
    **_engine_kwargs(settings.database_url),
)
_attach_statement_timeout(engine, settings.db_statement_timeout_ms)
AsyncSessionLocal = async_sessionmaker(engine, expire_on_commit=False)


def get_pool_status() -> dict[str, int | str]:
    """Return bounded numeric pool stats for operator metrics (no secrets)."""
    pool = engine.sync_engine.pool
    status: dict[str, int | str] = {"pool_class": type(pool).__name__}
    for attr in ("size", "checkedin", "checkedout", "overflow"):
        fn = getattr(pool, attr, None)
        if callable(fn):
            try:
                status[attr] = int(fn())
            except Exception:
                pass
    return status


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    async with AsyncSessionLocal() as session:
        yield session


@asynccontextmanager
async def get_worker_session() -> AsyncGenerator[AsyncSession, None]:
    """Context manager for Celery workers.

    Creates a dedicated AsyncEngine with NullPool bound strictly to the current
    asyncio event loop and disposes it upon completion. This prevents stale SSL
    sockets and closed event loop errors across prefork worker task invocations.
    """
    worker_engine = create_async_engine(
        settings.database_url,
        **_engine_kwargs(settings.database_url, use_null_pool=True),
    )
    _attach_statement_timeout(worker_engine, settings.db_worker_statement_timeout_ms)
    session_factory = async_sessionmaker(worker_engine, expire_on_commit=False)
    async with session_factory() as session:
        try:
            yield session
        finally:
            await worker_engine.dispose()
