import hashlib
import hmac
import json
import uuid
from dataclasses import dataclass
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.cache import cache
from app.mcp.auth.actor import ActorContext
from app.modules.audit.models.audit import AuditLog

APPROVAL_TTL_SECONDS = 300


@dataclass(frozen=True)
class ApprovalChallenge:
    approval_id: str
    expires_in: int
    description: str


def normalized_args_hash(arguments: dict[str, Any]) -> str:
    normalized = json.dumps(
        arguments,
        sort_keys=True,
        separators=(",", ":"),
        ensure_ascii=True,
        allow_nan=False,
    )
    return hashlib.sha256(normalized.encode("utf-8")).hexdigest()


async def request_approval(
    actor: ActorContext,
    tool_name: str,
    arguments: dict[str, Any],
    description: str,
    ttl: int = APPROVAL_TTL_SECONDS,
) -> ApprovalChallenge:
    approval_id = uuid.uuid4().hex
    approval = {
        "user_id": actor.user_id,
        "workspace_id": str(actor.workspace_id),
        "tool_name": tool_name,
        "arguments_hash": normalized_args_hash(arguments),
    }
    stored = await cache.set(f"mcp:approval:{approval_id}", approval, ttl=ttl)
    if not stored:
        raise RuntimeError("Approval service is unavailable")
    return ApprovalChallenge(approval_id, ttl, description)


async def consume_approval(
    approval_id: str,
    actor: ActorContext,
    tool_name: str,
    arguments: dict[str, Any],
) -> bool:
    if len(approval_id) != 32:
        return False
    try:
        uuid.UUID(hex=approval_id)
    except ValueError:
        return False

    approval = await cache.pop(f"mcp:approval:{approval_id}")
    if not isinstance(approval, dict):
        return False

    expected_hash = normalized_args_hash(arguments)
    return (
        approval.get("user_id") == actor.user_id
        and approval.get("workspace_id") == str(actor.workspace_id)
        and approval.get("tool_name") == tool_name
        and isinstance(approval.get("arguments_hash"), str)
        and hmac.compare_digest(approval["arguments_hash"], expected_hash)
    )


def add_approval_audit(
    db: AsyncSession,
    actor: ActorContext,
    tool_name: str,
    approval_id: str,
) -> None:
    db.add(
        AuditLog(
            user_id=actor.user_id,
            action="mcp.approval.consume",
            resource_type=tool_name[:50],
            resource_id=approval_id,
        )
    )


async def issue_approval_challenge(
    actor: ActorContext,
    tool_name: str,
    arguments: dict[str, Any],
    description: str,
) -> dict[str, Any]:
    challenge = await request_approval(actor, tool_name, arguments, description)
    return {
        "approval_required": True,
        "approval_id": challenge.approval_id,
        "expires_in": challenge.expires_in,
        "description": challenge.description,
    }


async def verify_and_audit_approval(
    db: AsyncSession,
    actor: ActorContext,
    tool_name: str,
    arguments: dict[str, Any],
    approval_id: str,
) -> None:
    if not await consume_approval(approval_id, actor, tool_name, arguments):
        raise PermissionError("Approval is invalid, expired, or bound to different arguments")
    add_approval_audit(db, actor, tool_name, approval_id)