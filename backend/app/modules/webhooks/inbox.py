"""Shared persistent webhook delivery deduplication (idempotency inbox)."""

from __future__ import annotations

import hashlib
import logging
from datetime import UTC, datetime

from sqlalchemy import func, select, update
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.infra_models import WebhookDelivery

logger = logging.getLogger(__name__)


def compute_payload_sha256(raw_body: bytes) -> str:
    return hashlib.sha256(raw_body).hexdigest()


def resolve_delivery_id(header_value: str | None, payload_sha256: str) -> str:
    """Use provider delivery ID header when present, else deterministic body hash."""
    if header_value and header_value.strip():
        return header_value.strip()[:255]
    return f"sha256:{payload_sha256}"


async def claim_webhook_delivery(
    db: AsyncSession,
    *,
    provider: str,
    delivery_id: str,
    event_type: str | None,
    payload_sha256: str,
) -> bool:
    """Atomically claim a webhook delivery.

    Returns False if already received/processed. Re-claims deliveries whose
    previous attempt ended in ``failed`` so provider retries are not dropped.
    """
    safe_provider = provider[:32]
    safe_delivery_id = delivery_id[:255]
    safe_event = event_type[:128] if event_type else None

    dialect = db.bind.dialect.name if db.bind is not None else ""
    if dialect == "postgresql":
        stmt = (
            pg_insert(WebhookDelivery)
            .values(
                provider=safe_provider,
                delivery_id=safe_delivery_id,
                event_type=safe_event,
                payload_sha256=payload_sha256,
                status="received",
            )
            .on_conflict_do_update(
                index_elements=["provider", "delivery_id"],
                set_={
                    "status": "received",
                    "error_class": None,
                    "received_at": func.now(),
                    "processed_at": None,
                },
                where=(WebhookDelivery.status == "failed"),
            )
            .returning(WebhookDelivery.id)
        )
        res = await db.execute(stmt)
        claimed = res.scalar_one_or_none() is not None
        await db.commit()
        return claimed

    # Portable fallback for SQLite/unit tests.
    existing = await db.scalar(
        select(WebhookDelivery).where(
            WebhookDelivery.provider == safe_provider,
            WebhookDelivery.delivery_id == safe_delivery_id,
        )
    )
    if existing is not None:
        if existing.status == "failed":
            existing.status = "received"
            existing.error_class = None
            existing.received_at = datetime.now(UTC)
            existing.processed_at = None
            await db.commit()
            return True
        return False
    db.add(
        WebhookDelivery(
            provider=safe_provider,
            delivery_id=safe_delivery_id,
            event_type=safe_event,
            payload_sha256=payload_sha256,
            status="received",
        )
    )
    try:
        await db.commit()
        return True
    except IntegrityError:
        await db.rollback()
        return False


async def mark_webhook_delivery(
    db: AsyncSession,
    *,
    provider: str,
    delivery_id: str,
    status: str,
    error_class: str | None = None,
) -> None:
    """Best-effort update of webhook delivery outcome."""
    try:
        await db.execute(
            update(WebhookDelivery)
            .where(
                WebhookDelivery.provider == provider[:32],
                WebhookDelivery.delivery_id == delivery_id[:255],
            )
            .values(
                status=status[:32],
                error_class=error_class[:128] if error_class else None,
                processed_at=datetime.now(UTC),
            )
        )
        await db.commit()
    except Exception as exc:
        await db.rollback()
        logger.warning(
            "Failed to update webhook delivery %s/%s (%s).",
            provider,
            delivery_id,
            type(exc).__name__,
        )
