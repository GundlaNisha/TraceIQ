"""Standalone release migration runner for pre-deploy jobs and CI/CD.

Usage:
    python -m app.db.migrate
"""

from __future__ import annotations

import logging
import sys
import time

from alembic import command
from alembic.config import Config
from sqlalchemy.exc import OperationalError

from app.core.config import settings

logger = logging.getLogger(__name__)


def run_migrations_with_retry(
    *,
    max_attempts: int = 5,
    base_delay_seconds: float = 2.0,
    config_path: str = "alembic.ini",
) -> None:
    """Apply Alembic migrations to head with bounded retry for DB wakeups."""
    if not settings.database_url:
        raise RuntimeError("DATABASE_URL is not configured.")

    alembic_cfg = Config(config_path)
    last_exc: Exception | None = None
    for attempt in range(1, max(1, max_attempts) + 1):
        try:
            command.upgrade(alembic_cfg, "head")
            logger.info("Alembic migrations applied successfully (attempt %d).", attempt)
            return
        except (OperationalError, OSError, TimeoutError) as exc:
            last_exc = exc
            if attempt >= max_attempts:
                break
            delay = min(base_delay_seconds * (2 ** (attempt - 1)), 20.0)
            logger.warning(
                "Migration attempt %d/%d failed (%s); retrying in %.1fs.",
                attempt,
                max_attempts,
                type(exc).__name__,
                delay,
            )
            time.sleep(delay)
    if last_exc is not None:
        raise last_exc


def main() -> int:
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s %(name)s %(message)s",
    )
    try:
        run_migrations_with_retry()
        return 0
    except Exception as exc:
        logger.error("Release migration failed (%s).", type(exc).__name__)
        return 1


if __name__ == "__main__":
    sys.exit(main())
