"""Lightweight, thread-safe, bounded-cardinality operational metrics registry."""

from __future__ import annotations

import threading
import time
from typing import Any


def normalize_route_group(path: str) -> str:
    """Collapse dynamic path segments into low-cardinality route groups."""
    if path.startswith("/api/v1/health"):
        return "/api/v1/health"
    if path == "/health":
        return "/health"
    if path.startswith("/api/v1/github/webhook"):
        return "/api/v1/github/webhook"
    if path.startswith("/api/v1/jira/webhook"):
        return "/api/v1/jira/webhook"
    if path.startswith("/api/v1/webhooks/clerk"):
        return "/api/v1/webhooks/clerk"
    if path.startswith("/api/v1/"):
        parts = path.split("/")
        if len(parts) >= 4 and parts[3]:
            return f"/api/v1/{parts[3][:32]}"
    if path.startswith("/mcp"):
        return "/mcp"
    return "other"


class _MetricsRegistry:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._started_at = time.time()
        self._http_counts: dict[tuple[str, str, str], int] = {}
        self._http_duration_ms: dict[str, list[float]] = {}  # [count, sum, max]
        self._task_counts: dict[tuple[str, str], int] = {}
        self._task_duration_ms: dict[str, list[float]] = {}
        self._webhook_counts: dict[tuple[str, str], int] = {}
        self._rate_limit_counts: dict[tuple[str, str], int] = {}

    def record_http(self, method: str, path: str, status_code: int, duration_ms: float) -> None:
        group = normalize_route_group(path)
        status_class = f"{status_code // 100}xx"
        key = (method.upper()[:10], group, status_class)
        with self._lock:
            if len(self._http_counts) < 256 or key in self._http_counts:
                self._http_counts[key] = self._http_counts.get(key, 0) + 1
            stats = self._http_duration_ms.get(group)
            if stats is None and len(self._http_duration_ms) < 64:
                self._http_duration_ms[group] = [1.0, duration_ms, duration_ms]
            elif stats is not None:
                stats[0] += 1.0
                stats[1] += duration_ms
                stats[2] = max(stats[2], duration_ms)

    def record_task(self, task_name: str, outcome: str, duration_ms: float | None = None) -> None:
        name = task_name[:120]
        key = (name, outcome[:24])
        with self._lock:
            if len(self._task_counts) < 128 or key in self._task_counts:
                self._task_counts[key] = self._task_counts.get(key, 0) + 1
            if duration_ms is not None:
                stats = self._task_duration_ms.get(name)
                if stats is None and len(self._task_duration_ms) < 64:
                    self._task_duration_ms[name] = [1.0, duration_ms, duration_ms]
                elif stats is not None:
                    stats[0] += 1.0
                    stats[1] += duration_ms
                    stats[2] = max(stats[2], duration_ms)

    def record_webhook(self, provider: str, outcome: str) -> None:
        key = (provider[:32], outcome[:32])
        with self._lock:
            if len(self._webhook_counts) < 64 or key in self._webhook_counts:
                self._webhook_counts[key] = self._webhook_counts.get(key, 0) + 1

    def record_rate_limit(self, tier: str, outcome: str) -> None:
        key = (tier[:32], outcome[:24])
        with self._lock:
            if len(self._rate_limit_counts) < 32 or key in self._rate_limit_counts:
                self._rate_limit_counts[key] = self._rate_limit_counts.get(key, 0) + 1

    def snapshot(self) -> dict[str, Any]:
        from app.db.session import get_pool_status

        with self._lock:
            http_counts = {
                f"{m}:{g}:{s}": c for (m, g, s), c in self._http_counts.items()
            }
            http_latency = {
                g: {
                    "count": int(s[0]),
                    "avg_ms": round(s[1] / s[0], 2) if s[0] else 0.0,
                    "max_ms": round(s[2], 2),
                }
                for g, s in self._http_duration_ms.items()
            }
            task_counts = {f"{t}:{o}": c for (t, o), c in self._task_counts.items()}
            task_latency = {
                t: {
                    "count": int(s[0]),
                    "avg_ms": round(s[1] / s[0], 2) if s[0] else 0.0,
                    "max_ms": round(s[2], 2),
                }
                for t, s in self._task_duration_ms.items()
            }
            webhooks = {f"{p}:{o}": c for (p, o), c in self._webhook_counts.items()}
            rate_limits = {f"{t}:{o}": c for (t, o), c in self._rate_limit_counts.items()}

        return {
            "uptime_seconds": int(time.time() - self._started_at),
            "http": {"requests": http_counts, "latency_ms": http_latency},
            "tasks": {"counts": task_counts, "latency_ms": task_latency},
            "webhooks": webhooks,
            "rate_limits": rate_limits,
            "db_pool": get_pool_status(),
        }

    def reset(self) -> None:
        with self._lock:
            self._http_counts.clear()
            self._http_duration_ms.clear()
            self._task_counts.clear()
            self._task_duration_ms.clear()
            self._webhook_counts.clear()
            self._rate_limit_counts.clear()


metrics = _MetricsRegistry()
