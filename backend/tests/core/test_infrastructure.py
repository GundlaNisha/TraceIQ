"""Unit and integration checks for P0/P1 infrastructure hardening."""

from __future__ import annotations

import asyncio
import json
import logging
from unittest.mock import MagicMock, patch

from httpx import ASGITransport, AsyncClient
from sqlalchemy.exc import OperationalError

from app.core.config import settings
from app.core.metrics import metrics, normalize_route_group
from app.core.observability import (
    JsonLogFormatter,
    SecretScrubbingFilter,
    bind_context,
    validate_or_mint_request_id,
)
from app.core.rate_limit import (
    _client_hash,
    check_rate_limit,
    classify_rate_limit,
    reset_local_buckets,
)
from app.db.migrate import run_migrations_with_retry
from app.db.session import (
    _ENGINE_STATEMENT_TIMEOUTS,
    _apply_local_statement_timeout,
    _engine_kwargs,
)
from app.main import app
from app.modules.webhooks.inbox import (
    claim_webhook_delivery,
    compute_payload_sha256,
    resolve_delivery_id,
)
from app.workers.celery_app import TASK_ROUTES, celery_app
from app.workers.dlq import resolve_task_queue, sanitize_task_args, scrub_sensitive_text
from app.workers.runner import run_async


# ---------------------------------------------------------------------------
# P0: Queues, reliability config, DLQ scrubbing, eager task error callback
# ---------------------------------------------------------------------------


def test_celery_queues_and_reliability_settings():
    assert TASK_ROUTES["app.workers.repo_index.index_repository"]["queue"] == "indexing"
    assert TASK_ROUTES["app.workers.repo_sync.sync_repository"]["queue"] == "sync"
    assert TASK_ROUTES["app.workers.impact_analysis.run_impact_analysis"]["queue"] == "impact"
    assert TASK_ROUTES["app.workers.pr_review.process_pr_review"]["queue"] == "ai_reviews"
    assert TASK_ROUTES["app.workers.maintenance.reap_stale_jobs"]["queue"] == "maintenance"

    assert celery_app.conf.task_acks_late is True
    assert celery_app.conf.task_reject_on_worker_lost is True
    assert celery_app.conf.worker_prefetch_multiplier == 1
    assert celery_app.conf.broker_transport_options["visibility_timeout"] >= 1800
    assert "reap-stale-jobs" in celery_app.conf.beat_schedule
    assert resolve_task_queue("app.workers.agent_tasks.custom", TASK_ROUTES, "sync") == "ai_reviews"


def test_scrub_sensitive_text_and_task_args():
    raw = (
        "clone failed https://x-access-token:ghs_supersecret@github.com/org/repo.git "
        "db postgresql+asyncpg://admin:dbpass123@host/db redis://:redispass@host:6379/0 "
        "AKIAIOSFODNN7EXAMPLE "
        "Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.abc "
        "nvapi-1234567890abcdef1234 sk-abcdef1234567890 "
        "url?secret=topsecret&ok=1"
    )
    cleaned = scrub_sensitive_text(raw)
    assert cleaned is not None
    for leaked in (
        "ghs_supersecret",
        "dbpass123",
        "redispass",
        "AKIAIOSFODNN7EXAMPLE",
        "eyJhbGciOiJIUzI1NiJ9",
        "nvapi-1234567890",
        "sk-abcdef1234567890",
        "topsecret",
    ):
        assert leaked not in cleaned
    assert "[REDACTED]" in cleaned

    summary = sanitize_task_args(
        ("repo-1", "x" * 200),
        {"api_key": "nvapi-secret", "diff_text": "huge diff", "count": 3},
    )
    assert "api_key=[REDACTED]" in summary
    assert "diff_text=[REDACTED]" in summary
    assert "nvapi-secret" not in summary
    assert "huge diff" not in summary
    assert "count=3" in summary


async def test_eager_runner_logs_background_exception(caplog):
    async def boom():
        raise ValueError("sensitive detail omitted")

    with caplog.at_level(logging.ERROR, logger="app.workers.runner"):
        task = run_async(boom)
        await asyncio.sleep(0.05)

    assert task.done()
    assert any("ValueError" in rec.message for rec in caplog.records)
    assert not any("sensitive detail" in rec.message for rec in caplog.records)


# ---------------------------------------------------------------------------
# P1.1: Database pool settings, PgBouncer-safe statement_timeout, migration CLI
# ---------------------------------------------------------------------------


def test_db_engine_kwargs_and_statement_timeout():
    pg_kwargs = _engine_kwargs("postgresql+asyncpg://user:pass@host/db")
    assert pg_kwargs["pool_pre_ping"] is True
    assert pg_kwargs["pool_size"] == settings.db_pool_size
    assert pg_kwargs["max_overflow"] == settings.db_max_overflow
    assert pg_kwargs["pool_timeout"] == settings.db_pool_timeout
    assert pg_kwargs["pool_recycle"] == settings.db_pool_recycle

    sqlite_kwargs = _engine_kwargs("sqlite+aiosqlite:///:memory:")
    assert "pool_size" not in sqlite_kwargs

    null_kwargs = _engine_kwargs("postgresql+asyncpg://user:pass@host/db", use_null_pool=True)
    assert "poolclass" in null_kwargs
    assert "pool_size" not in null_kwargs

    # Real SQLAlchemy Engine supports WeakKeyDictionary without leaks.
    from sqlalchemy import create_engine

    real_engine = create_engine("sqlite:///:memory:")
    try:
        _ENGINE_STATEMENT_TIMEOUTS[real_engine] = 15000
        pg_conn = MagicMock()
        pg_conn.dialect.name = "postgresql"
        pg_conn.engine = real_engine
        _apply_local_statement_timeout(MagicMock(), MagicMock(), pg_conn)
        pg_conn.exec_driver_sql.assert_called_once_with("SET LOCAL statement_timeout = 15000")

        sqlite_conn = MagicMock()
        sqlite_conn.dialect.name = "sqlite"
        sqlite_conn.engine = real_engine
        _apply_local_statement_timeout(MagicMock(), MagicMock(), sqlite_conn)
        sqlite_conn.exec_driver_sql.assert_not_called()
    finally:
        real_engine.dispose()


def test_migration_runner_retries_transient_error():
    calls = 0

    def flaky_upgrade(cfg, rev):
        nonlocal calls
        calls += 1
        if calls < 2:
            raise OperationalError("SELECT 1", {}, Exception("db waking"))

    with (
        patch.object(settings, "database_url", "postgresql+asyncpg://u:p@h/db"),
        patch("app.db.migrate.command.upgrade", side_effect=flaky_upgrade),
        patch("app.db.migrate.time.sleep") as sleep_mock,
    ):
        run_migrations_with_retry(max_attempts=3, base_delay_seconds=0.1)

    assert calls == 2
    sleep_mock.assert_called_once()


# ---------------------------------------------------------------------------
# P1.2: Request ID, JSON log formatting, secret filter, metrics endpoint
# ---------------------------------------------------------------------------


def test_request_id_validation_and_json_logging():
    assert validate_or_mint_request_id("req-abc_123.45:67") == "req-abc_123.45:67"
    minted = validate_or_mint_request_id("bad\r\ninjected header value")
    assert "\r" not in minted and "\n" not in minted and len(minted) == 32

    filt = SecretScrubbingFilter()
    formatter = JsonLogFormatter()
    with bind_context(request_id="req-42", workspace_id="ws-7", job_id="job-9"):
        record = logging.LogRecord(
            name="traceiq.test",
            level=logging.INFO,
            pathname=__file__,
            lineno=1,
            msg="token Bearer supersecret123456",
            args=(),
            exc_info=None,
        )
        assert filt.filter(record) is True
        parsed = json.loads(formatter.format(record))

    assert parsed["request_id"] == "req-42"
    assert parsed["workspace_id"] == "ws-7"
    assert parsed["job_id"] == "job-9"
    assert "supersecret123456" not in parsed["message"]
    assert "[REDACTED]" in parsed["message"]


def test_metrics_cardinality_normalization():
    metrics.reset()
    assert normalize_route_group("/api/v1/repositories/123e4567-e89b-12d3-a456-426614174000") == "/api/v1/repositories"
    assert normalize_route_group("/api/v1/health/metrics") == "/api/v1/health"
    assert normalize_route_group("/api/v1/github/webhook") == "/api/v1/github/webhook"

    metrics.record_http("GET", "/api/v1/repositories/abc", 200, 12.5)
    metrics.record_task("app.workers.repo_sync.sync_repository", "succeeded", 42.0)
    metrics.record_webhook("github", "duplicate")
    snap = metrics.snapshot()
    assert snap["http"]["requests"]["GET:/api/v1/repositories:2xx"] == 1
    assert snap["tasks"]["counts"]["app.workers.repo_sync.sync_repository:succeeded"] == 1
    assert snap["webhooks"]["github:duplicate"] == 1


async def test_health_metrics_requires_auth_and_sets_request_id():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res = await client.get(
            "/api/v1/health/metrics", headers={"X-Request-ID": "trace-check-1"}
        )
    assert res.status_code == 401
    assert res.headers.get("x-request-id") == "trace-check-1"
    assert res.headers.get("cache-control") == "no-store"


# ---------------------------------------------------------------------------
# P1.3: Webhook inbox idempotency & rate limiter fallback + 429
# ---------------------------------------------------------------------------


async def test_webhook_delivery_idempotency():
    payload_hash = compute_payload_sha256(b'{"action":"opened"}')
    assert resolve_delivery_id("deliv-1", payload_hash) == "deliv-1"
    assert resolve_delivery_id(None, payload_hash) == f"sha256:{payload_hash}"

    seen: set[tuple[str, str]] = set()

    class _FakeResult:
        def __init__(self, row_id):
            self._row_id = row_id

        def scalar_one_or_none(self):
            return self._row_id

    class _FakeDB:
        def __init__(self):
            self.bind = MagicMock()
            self.bind.dialect.name = "postgresql"
            self.pending_key = None

        async def execute(self, stmt):
            params = stmt.compile().params
            key = (params["provider"], params["delivery_id"])
            if key in seen:
                return _FakeResult(None)
            seen.add(key)
            return _FakeResult("row-1")

        async def commit(self):
            return None

    db = _FakeDB()
    assert await claim_webhook_delivery(
        db,
        provider="github",
        delivery_id="deliv-1",
        event_type="pull_request",
        payload_sha256=payload_hash,
    ) is True
    assert await claim_webhook_delivery(
        db,
        provider="github",
        delivery_id="deliv-1",
        event_type="pull_request",
        payload_sha256=payload_hash,
    ) is False


async def test_rate_limiter_tiers_and_429_enforcement():
    reset_local_buckets()
    assert classify_rate_limit("/api/v1/health/liveness", "GET") is None
    assert classify_rate_limit("/api/v1/github/webhook", "POST")[0] == "webhook"
    assert classify_rate_limit("/api/v1/repositories/abc/sync", "POST")[0] == "ai"
    assert classify_rate_limit("/api/v1/repositories", "GET")[0] == "api"

    # trust_proxy_headers=True reads rightmost IP so spoofed left entries map identically.
    with patch.object(settings, "trust_proxy_headers", True):
        req_a = MagicMock(
            client=MagicMock(host="10.0.0.1"),
            headers={"X-Forwarded-For": "1.1.1.1, 203.0.113.9"},
        )
        req_b = MagicMock(
            client=MagicMock(host="10.0.0.1"),
            headers={"X-Forwarded-For": "9.9.9.9, 203.0.113.9"},
        )
        assert _client_hash(req_a) == _client_hash(req_b)

    assert classify_rate_limit("/api/v1/requirements/123/analyze", "POST")[0] == "ai"

    with (
        patch.object(settings, "environment", "test"),
        patch.object(settings, "rate_limit_enabled", True),
        patch.object(settings, "rate_limit_api_per_minute", 2),
        patch.object(settings, "trust_proxy_headers", False),
    ):
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            r1 = await client.get(
                "/api/v1/health/metrics",
                headers={"X-Forwarded-For": "1.1.1.1", "Origin": "http://localhost:3000"},
            )
            r2 = await client.get(
                "/api/v1/health/metrics",
                headers={"X-Forwarded-For": "2.2.2.2", "Origin": "http://localhost:3000"},
            )
            r3 = await client.get(
                "/api/v1/health/metrics",
                headers={"X-Forwarded-For": "3.3.3.3", "Origin": "http://localhost:3000"},
            )

    # trust_proxy_headers=False ignores spoofed X-Forwarded-For, so 3rd request hits 429 with CORS headers.
    assert r1.status_code == 401
    assert r2.status_code == 401
    assert r3.status_code == 429
    assert int(r3.headers["retry-after"]) >= 1
    assert r3.headers["x-ratelimit-remaining"] == "0"
    assert r3.headers.get("access-control-allow-origin") == "http://localhost:3000"
    assert "Retry-After" in r3.headers.get("access-control-expose-headers", "")
    assert await check_rate_limit(MagicMock(url=MagicMock(path="/health"), method="GET")) is None
    reset_local_buckets()


def test_task_postrun_does_not_double_count_retry():
    from app.workers.celery_app import on_task_postrun, on_task_retry

    metrics.reset()
    fake_task = MagicMock()
    fake_task.name = "app.workers.repo_sync.sync_repository"
    on_task_retry(sender=fake_task)
    on_task_postrun(task_id="t-1", task=fake_task, state="RETRY")
    snap = metrics.snapshot()
    assert snap["tasks"]["counts"]["app.workers.repo_sync.sync_repository:retried"] == 1


async def test_webhook_inbox_reclaims_failed_delivery():
    class _FakeScalarRow:
        def __init__(self, status: str):
            self.status = status
            self.error_class = "ConnectionError"
            self.received_at = None
            self.processed_at = None

    row = _FakeScalarRow("failed")

    class _FakeSqliteDB:
        def __init__(self):
            self.bind = MagicMock()
            self.bind.dialect.name = "sqlite"
            self.commits = 0

        async def scalar(self, stmt):
            return row

        async def commit(self):
            self.commits += 1

    db = _FakeSqliteDB()
    # Failed row is re-claimed so provider retries succeed.
    assert await claim_webhook_delivery(
        db,
        provider="github",
        delivery_id="deliv-retry",
        event_type="push",
        payload_sha256="abc123",
    ) is True
    assert row.status == "received"
    assert row.error_class is None

    # Already-received row is deduplicated.
    assert await claim_webhook_delivery(
        db,
        provider="github",
        delivery_id="deliv-retry",
        event_type="push",
        payload_sha256="abc123",
    ) is False
