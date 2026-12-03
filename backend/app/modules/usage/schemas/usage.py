from datetime import UTC, datetime
from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, field_serializer


class UsageTotals(BaseModel):
    calls: int = 0
    successful_calls: int = 0
    failed_calls: int = 0
    cache_hits: int = 0
    input_tokens: int = 0
    output_tokens: int = 0
    total_tokens: int = 0
    cost: Decimal = Decimal(0)
    unpriced_calls: int = 0

    @field_serializer("cost")
    def serialize_cost(self, value: Decimal, _info):
        return format(value, "f")


class UsageModelBreakdown(BaseModel):
    provider: str
    model: str
    calls: int = 0
    failed_calls: int = 0
    cache_hits: int = 0
    input_tokens: int = 0
    output_tokens: int = 0
    total_tokens: int = 0
    cost: Decimal = Decimal(0)
    unpriced_calls: int = 0

    @field_serializer("cost")
    def serialize_cost(self, value: Decimal, _info):
        return format(value, "f")


class UsageGroup(BaseModel):
    service: str
    label: str
    calls: int = 0
    failed_calls: int = 0
    cache_hits: int = 0
    input_tokens: int = 0
    output_tokens: int = 0
    total_tokens: int = 0
    cost: Decimal = Decimal(0)
    unpriced_calls: int = 0
    models: list[UsageModelBreakdown] = []

    @field_serializer("cost")
    def serialize_cost(self, value: Decimal, _info):
        return format(value, "f")


class UsageRequirementBreakdown(BaseModel):
    requirement_id: UUID
    repository_id: UUID | None = None
    title: str
    repository_name: str | None = None
    calls: int = 0
    input_tokens: int = 0
    output_tokens: int = 0
    total_tokens: int = 0
    cost: Decimal = Decimal(0)
    unpriced_calls: int = 0

    @field_serializer("cost")
    def serialize_cost(self, value: Decimal, _info):
        return format(value, "f")


class UsageSummaryResponse(BaseModel):
    tracking_since: datetime | None = None
    currency: str = "USD"
    totals: UsageTotals
    groups: list[UsageGroup] = []
    by_requirement: list[UsageRequirementBreakdown] = []

    @field_serializer("tracking_since")
    def serialize_tracking_since(self, value: datetime | None, _info):
        if value is None:
            return None
        if value.tzinfo is None:
            value = value.replace(tzinfo=UTC)
        return value.isoformat()
