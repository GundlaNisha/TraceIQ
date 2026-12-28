"""Structured logging, correlation ID propagation, secret scrubbing, and optional telemetry hooks."""

from __future__ import annotations

import json
import logging
import re
import uuid
from collections.abc import Iterator
from contextlib import contextmanager
from contextvars import ContextVar
from datetime import UTC, datetime
from typing import Any

from app.core.config import settings
from app.workers.dlq import scrub_sensitive_text

request_id_var: ContextVar[str | None] = ContextVar("request_id", default=None)
trace_id_var: ContextVar[str | None] = ContextVar("trace_id", default=None)
workspace_id_var: ContextVar[str | None] = ContextVar("workspace_id", default=None)
user_id_var: ContextVar[str | None] = ContextVar("user_id", default=None)
job_id_var: ContextVar[str | None] = ContextVar("job_id", default=None)

_SAFE_REQUEST_ID_RE = re.compile(r"^[A-Za-z0-9._:\-]{1,128}$")
_LOGGING_CONFIGURED = False


def sanitize_identifier(value: str | None) -> str | None:
    """Keep only bounded safe identifiers for correlation headers and logs."""
    if not value:
        return None
    candidate = value.strip()
    return candidate if _SAFE_REQUEST_ID_RE.match(candidate) else None


def validate_or_mint_request_id(header_value: str | None) -> str:
    """Accept a bounded, safe client X-Request-ID or mint a fresh UUID4 hex."""
    return sanitize_identifier(header_value) or uuid.uuid4().hex


def current_context() -> dict[str, str]:
    """Return active non-empty correlation identifiers."""
    ctx: dict[str, str] = {}
    for key, var in (
        ("request_id", request_id_var),
        ("trace_id", trace_id_var),
        ("workspace_id", workspace_id_var),
        ("user_id", user_id_var),
        ("job_id", job_id_var),
    ):
        val = var.get()
        if val:
            ctx[key] = val
    return ctx


@contextmanager
def bind_context(
    *,
    request_id: str | None = None,
    trace_id: str | None = None,
    workspace_id: str | None = None,
    user_id: str | None = None,
    job_id: str | None = None,
) -> Iterator[None]:
    """Temporarily bind correlation IDs and always reset on exit."""
    tokens = []
    for var, val in (
        (request_id_var, request_id),
        (trace_id_var, trace_id),
        (workspace_id_var, workspace_id),
        (user_id_var, user_id),
        (job_id_var, job_id),
    ):
        if val is not None:
            tokens.append((var, var.set(str(val)[:128])))
    try:
        yield
    finally:
        for var, token in reversed(tokens):
            var.reset(token)


class SecretScrubbingFilter(logging.Filter):
    """Attach correlation IDs and scrub secrets from log records."""

    def filter(self, record: logging.LogRecord) -> bool:
        try:
            rendered = record.getMessage()
            scrubbed = scrub_sensitive_text(rendered, max_length=4000) or ""
            if scrubbed != rendered:
                record.msg = scrubbed
                record.args = None
        except Exception:
            pass

        record.request_id = request_id_var.get() or "-"
        record.trace_id = trace_id_var.get() or "-"
        record.workspace_id = workspace_id_var.get() or "-"
        record.job_id = job_id_var.get() or "-"
        return True


class JsonLogFormatter(logging.Formatter):
    """Compact structured JSON log formatter for log aggregation systems."""

    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, Any] = {
            "timestamp": datetime.fromtimestamp(record.created, tz=UTC).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": scrub_sensitive_text(record.getMessage(), max_length=4000) or "",
        }
        ctx_fallbacks = {
            "request_id": request_id_var,
            "trace_id": trace_id_var,
            "workspace_id": workspace_id_var,
            "job_id": job_id_var,
        }
        for field, var in ctx_fallbacks.items():
            val = getattr(record, field, None)
            if not val or val == "-":
                val = var.get()
            if val and val != "-":
                payload[field] = val
        if record.exc_info:
            payload["exception"] = (
                scrub_sensitive_text(self.formatException(record.exc_info), max_length=4000)
                or ""
            )
        return json.dumps(payload, separators=(",", ":"), ensure_ascii=True)


def configure_logging() -> None:
    """Configure root logging once with correlation IDs and secret redaction."""
    global _LOGGING_CONFIGURED
    root = logging.getLogger()
    level = getattr(logging, settings.log_level.upper(), logging.INFO)
    root.setLevel(level)

    resolved_format = (
        settings.log_format.strip().lower()
        if settings.log_format
        else ("json" if settings.environment.lower() == "production" else "text")
    )

    if not _LOGGING_CONFIGURED:
        handler = logging.StreamHandler()
        handler.addFilter(SecretScrubbingFilter())
        if resolved_format == "json":
            handler.setFormatter(JsonLogFormatter())
        else:
            handler.setFormatter(
                logging.Formatter(
                    "%(asctime)s %(levelname)s [req=%(request_id)s] %(name)s: %(message)s"
                )
            )
        if root.handlers:
            for existing in root.handlers:
                existing.addFilter(SecretScrubbingFilter())
                if resolved_format == "json":
                    existing.setFormatter(JsonLogFormatter())
        else:
            root.addHandler(handler)
        _LOGGING_CONFIGURED = True


def init_optional_telemetry() -> dict[str, str]:
    """Activate optional Sentry/OTel SDKs only when configured and installed."""
    logger = logging.getLogger(__name__)
    status: dict[str, str] = {"sentry": "disabled", "otel": "disabled"}

    if settings.sentry_dsn:
        try:
            import sentry_sdk  # type: ignore[import-not-found]

            def _before_send(event: dict[str, Any], hint: Any) -> dict[str, Any]:
                request_data = event.get("request")
                if isinstance(request_data, dict):
                    request_data.pop("cookies", None)
                    headers = request_data.get("headers")
                    if isinstance(headers, dict):
                        for key in list(headers.keys()):
                            if key.lower() in {"authorization", "cookie", "x-api-key"}:
                                headers[key] = "[REDACTED]"
                return event

            sentry_sdk.init(
                dsn=settings.sentry_dsn,
                environment=settings.environment,
                send_default_pii=False,
                traces_sample_rate=0.1,
                before_send=_before_send,
            )
            status["sentry"] = "enabled"
        except ImportError:
            logger.warning("SENTRY_DSN is set but sentry-sdk is not installed.")
            status["sentry"] = "sdk_missing"
        except Exception as exc:
            logger.warning("Sentry initialization failed (%s).", type(exc).__name__)
            status["sentry"] = "error"

    if settings.otel_exporter_otlp_endpoint:
        try:
            from opentelemetry import trace  # type: ignore[import-not-found]
            from opentelemetry.exporter.otlp.proto.http.trace_exporter import (  # type: ignore[import-not-found]
                OTLPSpanExporter,
            )
            from opentelemetry.sdk.trace import TracerProvider  # type: ignore[import-not-found]
            from opentelemetry.sdk.trace.export import (  # type: ignore[import-not-found]
                BatchSpanProcessor,
            )

            if not isinstance(trace.get_tracer_provider(), TracerProvider):
                provider = TracerProvider()
                exporter = OTLPSpanExporter(endpoint=settings.otel_exporter_otlp_endpoint)
                provider.add_span_processor(BatchSpanProcessor(exporter))
                trace.set_tracer_provider(provider)
            status["otel"] = "enabled"
        except ImportError:
            logger.warning(
                "OTEL_EXPORTER_OTLP_ENDPOINT is set but opentelemetry OTLP packages are not installed."
            )
            status["otel"] = "sdk_missing"
        except Exception as exc:
            logger.warning("OpenTelemetry initialization failed (%s).", type(exc).__name__)
            status["otel"] = "error"

    return status
