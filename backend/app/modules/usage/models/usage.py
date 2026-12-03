import uuid
from datetime import datetime
from decimal import Decimal
from typing import Any

from sqlalchemy import (
    BigInteger,
    Boolean,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base.mixins import UUIDPrimaryKeyMixin
from app.db.base.models import Base


class AIUsageEvent(UUIDPrimaryKeyMixin, Base):
    """One AI provider attempt, used for token and cost accounting.

    The ledger is intentionally append-only and stores counts/identifiers only —
    never prompt or response text.
    """

    __tablename__ = "ai_usage_events"

    __table_args__ = (
        Index("ix_ai_usage_events_workspace_created", "workspace_id", "created_at"),
        Index("ix_ai_usage_events_repository_created", "repository_id", "created_at"),
        Index("ix_ai_usage_events_requirement_created", "requirement_id", "created_at"),
        Index("ix_ai_usage_events_service_created", "service", "created_at"),
        Index("ix_ai_usage_events_source", "source_type", "source_id"),
        Index("ix_ai_usage_events_event_key", "event_key", unique=True),
    )

    workspace_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("workspaces.id", ondelete="SET NULL"), nullable=True
    )
    user_id: Mapped[str | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    repository_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("repositories.id", ondelete="SET NULL"), nullable=True
    )
    requirement_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("requirements.id", ondelete="SET NULL"), nullable=True
    )

    # repo_indexing | retrieval | impact_analysis | pr_review |
    # agent_chat | agent_verify | agent_draft | agent_classification | other
    service: Mapped[str] = mapped_column(String(32), nullable=False)
    # embedding | structured_completion | chat_completion
    operation: Mapped[str] = mapped_column(String(32), nullable=False)

    provider: Mapped[str] = mapped_column(String(32), nullable=False)
    model: Mapped[str] = mapped_column(String(128), nullable=False)

    source_type: Mapped[str | None] = mapped_column(String(32), nullable=True)
    source_id: Mapped[str | None] = mapped_column(String(64), nullable=True)

    attempt: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    batch_index: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # success | failed | cache_hit
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="success")

    prompt_tokens: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    completion_tokens: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    cached_tokens: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    total_tokens: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)

    input_cost: Mapped[Decimal] = mapped_column(
        Numeric(14, 8), nullable=False, default=Decimal(0)
    )
    output_cost: Mapped[Decimal] = mapped_column(
        Numeric(14, 8), nullable=False, default=Decimal(0)
    )
    total_cost: Mapped[Decimal] = mapped_column(
        Numeric(14, 8), nullable=False, default=Decimal(0)
    )
    currency: Mapped[str] = mapped_column(String(3), nullable=False, default="USD")

    input_price_per_1m: Mapped[Decimal | None] = mapped_column(
        Numeric(14, 8), nullable=True
    )
    output_price_per_1m: Mapped[Decimal | None] = mapped_column(
        Numeric(14, 8), nullable=True
    )
    # litellm | override | local | unknown
    pricing_source: Mapped[str] = mapped_column(
        String(24), nullable=False, default="unknown"
    )
    estimated: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    latency_ms: Mapped[int | None] = mapped_column(Integer, nullable=True)
    request_hash: Mapped[str | None] = mapped_column(String(64), nullable=True)
    event_key: Mapped[str] = mapped_column(String(160), nullable=False)
    meta: Mapped[dict[str, Any]] = mapped_column(
        JSONB, nullable=False, default=dict
    )

    created_at: Mapped[datetime] = mapped_column(
        server_default=func.now(), nullable=False
    )
