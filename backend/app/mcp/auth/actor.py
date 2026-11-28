from collections.abc import Callable
from contextvars import ContextVar
from dataclasses import dataclass
from uuid import UUID

from mcp.server.auth.middleware.auth_context import get_access_token
from mcp.server.auth.provider import AccessToken

_stdio_access_token: ContextVar[AccessToken | None] = ContextVar(
    "traceiq_stdio_access_token", default=None
)
_stdio_token_getter: ContextVar[Callable[[], AccessToken | None] | None] = ContextVar(
    "traceiq_stdio_token_getter", default=None
)


@dataclass(frozen=True)
class ActorContext:
    user_id: str
    workspace_id: UUID
    scopes: frozenset[str]

    @classmethod
    def from_access_token(
        cls, token: AccessToken, workspace_id: UUID | str
    ) -> "ActorContext":
        if not token.subject:
            raise ValueError("Access token has no user subject")
        token_workspace = (token.claims or {}).get("workspace_id")
        requested_workspace = UUID(str(workspace_id))
        if token_workspace and UUID(str(token_workspace)) != requested_workspace:
            raise PermissionError("Workspace is outside the authorized token context")
        return cls(
            user_id=token.subject,
            workspace_id=requested_workspace,
            scopes=frozenset(token.scopes),
        )


def require_scopes(actor: ActorContext, *required: str) -> None:
    missing = set(required).difference(actor.scopes)
    if missing:
        raise PermissionError("Missing required MCP scope")


def get_actor_context(workspace_id: UUID | str) -> ActorContext:
    getter = _stdio_token_getter.get()
    token = (
        get_access_token()
        or (getter() if getter is not None else None)
        or _stdio_access_token.get()
    )
    if token is None:
        raise PermissionError("A valid TraceIQ MCP access token is required")
    actor = ActorContext.from_access_token(token, workspace_id)
    require_scopes(actor, "read")
    return actor