"""Shared infrastructure persistence models (DLQ & webhook delivery inbox).

Strictly stores operational metadata only — never raw secrets, access tokens,
credentials, or full third-party PII payloads.
"""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import DateTime, Index, Integer, String, Text, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base.mixins import TimestampMixin, UUIDPrimaryKeyMixin
from app.db.base.models import Base


class FailedTask(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Dead-letter ledger for background tasks that exhausted retries or failed fatally."""

    __tablename__ = "failed_tasks"
    __table_args__ = (
        Index("ix_failed_tasks_status_created_at", "status", "created_at"),
    )

    task_id: Mapped[str] = mapped_column(String(128), nullable=False, index=True)
    task_name: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    queue: Mapped[str] = mapped_column(String(64), nullable=False, default="sync")
    correlation_id: Mapped[str | None] = mapped_column(
        String(128), nullable=True, index=True
    )
    args_summary: Mapped[str | None] = mapped_column(String(512), nullable=True)
    error_class: Mapped[str] = mapped_column(String(128), nullable=False)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    retries: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    status: Mapped[str] = mapped_column(
        String(32), nullable=False, default="dead", index=True
    )  # dead | requeued | resolved


class WebhookDelivery(UUIDPrimaryKeyMixin, Base):
    """Idempotency inbox for inbound webhooks (GitHub, Clerk, Jira)."""

    __tablename__ = "webhook_deliveries"
    __table_args__ = (
        UniqueConstraint(
            "provider", "delivery_id", name="uq_webhook_deliveries_provider_delivery"
        ),
        Index("ix_webhook_deliveries_provider_received_at", "provider", "received_at"),
    )

    provider: Mapped[str] = mapped_column(String(32), nullable=False)
    delivery_id: Mapped[str] = mapped_column(String(255), nullable=False)
    event_type: Mapped[str | None] = mapped_column(String(128), nullable=True)
    payload_sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    status: Mapped[str] = mapped_column(
        String(32), nullable=False, default="received"
    )  # received | processed | failed
    error_class: Mapped[str | None] = mapped_column(String(128), nullable=True)
    received_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    processed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
