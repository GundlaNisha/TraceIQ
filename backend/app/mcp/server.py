from urllib.parse import urlsplit

from mcp.server import MCPServer
from mcp.server.auth.settings import AuthSettings, ClientRegistrationOptions, RevocationOptions
from mcp.server.transport_security import TransportSecuritySettings
from mcp.types import ToolAnnotations
from starlette.applications import Starlette
from starlette.requests import Request
from starlette.responses import JSONResponse

from app.core.config import settings
from app.mcp.auth.oauth_provider import TraceIQOAuthProvider
from app.mcp.auth.token_issuer import MCPTokenIssuer
from app.mcp.tools.agent import (
    create_agent_session,
    decide_agent_approval,
    list_agent_sessions,
    send_agent_message,
)
from app.mcp.tools.jira import (
    import_jira_issue,
    post_jira_comment,
    search_jira_issues,
    sync_all_jira_issues,
    sync_jira_requirement,
    transition_jira_issue,
)
from app.mcp.tools.jobs import get_workspace_job_status
from app.mcp.tools.projects import (
    list_project_documents,
    list_workspace_projects,
)
from app.mcp.tools.repositories import (
    list_workspace_repositories,
    read_repository_file,
    reindex_workspace_repository,
    search_workspace_code,
    sync_workspace_repository,
)
from app.mcp.tools.requirements import (
    create_requirement,
    delete_requirement,
    list_workspace_requirements,
    update_requirement,
)
from app.mcp.tools.reviews import (
    get_workspace_pr_review,
    list_workspace_pr_reviews,
    post_pr_review_comment_to_github,
    trigger_pr_review,
)
from app.mcp.tools.traceability import (
    delete_impact_analysis,
    get_impact_analysis_status,
    list_workspace_traceability,
    trigger_impact_analysis,
)
from app.mcp.tools.workspace import (
    invite_workspace_member,
    list_workspace_members,
    remove_workspace_member,
    update_workspace_member_role,
)


def create_mcp_server() -> MCPServer:
    options = {}
    if settings.mcp_server_enabled:
        required = (
            settings.mcp_oauth_issuer,
            settings.mcp_resource_url,
            settings.mcp_oauth_signing_key,
            settings.mcp_oauth_signing_key_id,
            settings.clerk_jwks_url,
            settings.clerk_jwt_issuer,
            settings.frontend_url,
        )
        if not all(required):
            raise RuntimeError("MCP OAuth, Clerk, signing, and consent settings must be configured")

        resource = urlsplit(settings.mcp_resource_url)
        issuer = urlsplit(settings.mcp_oauth_issuer)
        if any((resource.username, resource.password, resource.query, resource.fragment)):
            raise RuntimeError("The MCP resource URL must not contain credentials, query, or fragment")
        if any((issuer.username, issuer.password, issuer.query, issuer.fragment)):
            raise RuntimeError("The MCP OAuth issuer must not contain credentials, query, or fragment")
        if issuer.path not in ("", "/"):
            raise RuntimeError("MCP_OAUTH_ISSUER must be the public backend origin")
        if resource.path != "/mcp":
            raise RuntimeError("MCP_RESOURCE_URL must point to the /mcp endpoint")
        if (
            resource.scheme != issuer.scheme
            or resource.hostname != issuer.hostname
            or resource.port != issuer.port
        ):
            raise RuntimeError("MCP issuer and resource must use the same public host")

        if settings.environment.lower() == "production":
            if not settings.database_url:
                raise RuntimeError("DATABASE_URL must be configured for hosted MCP")
            if resource.scheme != "https" or issuer.scheme != "https":
                raise RuntimeError("MCP issuer and resource URLs must use HTTPS in production")
            frontend = urlsplit(settings.frontend_url)
            if (
                frontend.scheme != "https"
                or not frontend.hostname
                or frontend.path not in ("", "/")
                or frontend.query
                or frontend.fragment
            ):
                raise RuntimeError("FRONTEND_URL must be the deployed HTTPS frontend origin")
            jwks_url = settings.mcp_oauth_jwks_url or (
                f"{settings.mcp_oauth_issuer.rstrip('/')}/.well-known/jwks.json"
            )
            if urlsplit(jwks_url).scheme != "https":
                raise RuntimeError("MCP_OAUTH_JWKS_URL must use HTTPS in production")
            if not settings.credential_encryption_key:
                raise RuntimeError("CREDENTIAL_ENCRYPTION_KEY must be configured for hosted MCP")
            redis_host = urlsplit(settings.redis_url).hostname
            if not redis_host or redis_host.lower() in {"localhost", "127.0.0.1", "::1"}:
                raise RuntimeError("REDIS_URL must point to the deployed Redis service")

        if not 60 <= settings.mcp_access_token_ttl_seconds <= 3600:
            raise RuntimeError("MCP_ACCESS_TOKEN_TTL_SECONDS must be between 60 and 3600")

        try:
            MCPTokenIssuer.from_settings().jwks()
        except Exception as exc:
            raise RuntimeError("MCP_OAUTH_SIGNING_KEY is not a valid RSA private key") from exc

        options = {
            "auth": AuthSettings(
                issuer_url=settings.mcp_oauth_issuer.rstrip("/"),
                resource_server_url=settings.mcp_resource_url,
                validate_token_resource=True,
                client_registration_options=ClientRegistrationOptions(
                    enabled=True,
                    valid_scopes=["read", "write", "admin", "external"],
                    default_scopes=["read"],
                ),
                revocation_options=RevocationOptions(enabled=True),
            ),
            "auth_server_provider": TraceIQOAuthProvider(),
        }

    server = MCPServer("TraceIQ", version="0.1.0", **options)
    _register_tools(server)
    if settings.mcp_server_enabled:

        @server.custom_route("/.well-known/jwks.json", methods=["GET"])
        async def jwks(_request: Request) -> JSONResponse:
            return JSONResponse(MCPTokenIssuer.from_settings().jwks())

    return server


def create_mcp_http_app(server: MCPServer) -> Starlette:
    resource_host = urlsplit(settings.mcp_resource_url).netloc
    origins = settings.allowed_origins
    if not isinstance(origins, list):
        origins = [origin.strip() for origin in origins.split(",") if origin.strip()]
    local_origins = (
        []
        if settings.environment.lower() == "production"
        else ["http://localhost:3000", "http://127.0.0.1:3000"]
    )
    origins = list(dict.fromkeys([*origins, *local_origins]))
    local_hosts = [] if settings.environment.lower() == "production" else ["localhost", "127.0.0.1"]
    allowed_hosts = list(dict.fromkeys([resource_host, *local_hosts]))
    return server.streamable_http_app(
        streamable_http_path="/mcp",
        stateless_http=True,
        max_request_body_size=1_048_576,
        transport_security=TransportSecuritySettings(
            enable_dns_rebinding_protection=True,
            allowed_hosts=allowed_hosts,
            allowed_origins=origins,
        ),
    )


def _register_tools(server: MCPServer) -> None:
    tool_specs = [
        (
            list_workspace_repositories,
            "list_workspace_repositories",
            "List repositories in a workspace the authenticated user belongs to. Read-only; results are paginated.",
            ToolAnnotations(readOnlyHint=True, destructiveHint=False, openWorldHint=False),
        ),
        (
            sync_workspace_repository,
            "sync_workspace_repository",
            "Enqueue a repository snapshot sync and code index job. Requires write scope and member role.",
            ToolAnnotations(readOnlyHint=False, destructiveHint=False, openWorldHint=True),
        ),
        (
            reindex_workspace_repository,
            "reindex_workspace_repository",
            "Enqueue a code reindex job from the latest repository snapshot. Requires write scope and member role.",
            ToolAnnotations(readOnlyHint=False, destructiveHint=False, openWorldHint=False),
        ),
        (
            list_workspace_requirements,
            "list_workspace_requirements",
            "List requirements in a workspace the authenticated user belongs to. Read-only; text is truncated and results are paginated.",
            ToolAnnotations(readOnlyHint=True, destructiveHint=False, openWorldHint=False),
        ),
        (
            create_requirement,
            "create_requirement",
            "Create a requirement in an authorized workspace repository. Requires write scope and member role.",
            ToolAnnotations(readOnlyHint=False, destructiveHint=False, openWorldHint=False),
        ),
        (
            update_requirement,
            "update_requirement",
            "Update a requirement in an authorized workspace. Requires write scope and member role.",
            ToolAnnotations(readOnlyHint=False, destructiveHint=False, openWorldHint=False),
        ),
        (
            delete_requirement,
            "delete_requirement",
            "Delete a requirement and dependent records. Requires admin scope, admin/owner role, and a server-issued approval ID.",
            ToolAnnotations(readOnlyHint=False, destructiveHint=True, openWorldHint=False),
        ),
        (
            list_workspace_traceability,
            "list_workspace_traceability",
            "List bounded workspace traceability rows with recent analysis and review status. Read-only and paginated.",
            ToolAnnotations(readOnlyHint=True, destructiveHint=False, openWorldHint=False),
        ),
        (
            trigger_impact_analysis,
            "trigger_impact_analysis",
            "Enqueue an impact analysis job for a workspace requirement. Requires write scope and member role.",
            ToolAnnotations(readOnlyHint=False, destructiveHint=False, openWorldHint=False),
        ),
        (
            get_impact_analysis_status,
            "get_impact_analysis_status",
            "Poll status and summary metrics for a workspace impact analysis job. Read-only.",
            ToolAnnotations(readOnlyHint=True, destructiveHint=False, openWorldHint=False),
        ),
        (
            delete_impact_analysis,
            "delete_impact_analysis",
            "Delete an impact analysis job and its stored results. Requires admin scope, admin/owner role, and approval ID.",
            ToolAnnotations(readOnlyHint=False, destructiveHint=True, openWorldHint=False),
        ),
        (
            search_jira_issues,
            "search_jira_issues",
            "Search Jira issues using the workspace's connected Jira integration. Read-only.",
            ToolAnnotations(readOnlyHint=True, destructiveHint=False, openWorldHint=True),
        ),
        (
            import_jira_issue,
            "import_jira_issue",
            "Import a Jira issue as a requirement in an authorized workspace repository. Requires write scope and member role.",
            ToolAnnotations(readOnlyHint=False, destructiveHint=False, openWorldHint=True),
        ),
        (
            sync_jira_requirement,
            "sync_jira_requirement",
            "Sync a Jira-linked requirement with upstream Jira changes. Requires write scope and member role.",
            ToolAnnotations(readOnlyHint=False, destructiveHint=False, openWorldHint=True),
        ),
        (
            transition_jira_issue,
            "transition_jira_issue",
            "Transition a linked Jira issue status externally. Requires external scope, member role, and approval ID.",
            ToolAnnotations(readOnlyHint=False, destructiveHint=False, openWorldHint=True),
        ),
        (
            post_jira_comment,
            "post_jira_comment",
            "Post a comment to a linked Jira issue externally. Requires external scope, member role, and approval ID.",
            ToolAnnotations(readOnlyHint=False, destructiveHint=False, openWorldHint=True),
        ),
        (
            list_workspace_pr_reviews,
            "list_workspace_pr_reviews",
            "List recent PR reviews for repositories in a workspace the authenticated user belongs to. Read-only and paginated.",
            ToolAnnotations(readOnlyHint=True, destructiveHint=False, openWorldHint=False),
        ),
        (
            trigger_pr_review,
            "trigger_pr_review",
            "Enqueue an AI pull request review job for a workspace repository. Requires write scope and member role.",
            ToolAnnotations(readOnlyHint=False, destructiveHint=False, openWorldHint=True),
        ),
        (
            post_pr_review_comment_to_github,
            "post_pr_review_comment_to_github",
            "Post a completed PR review comment externally to GitHub. Requires external scope, member role, and approval ID.",
            ToolAnnotations(readOnlyHint=False, destructiveHint=False, openWorldHint=True),
        ),
        (
            list_workspace_members,
            "list_workspace_members",
            "List member IDs and roles for an authorized workspace. Requires admin scope and admin/owner membership.",
            ToolAnnotations(readOnlyHint=True, destructiveHint=False, openWorldHint=False),
        ),
        (
            invite_workspace_member,
            "invite_workspace_member",
            "Invite a member to an authorized workspace. Requires admin scope, admin/owner role, and approval ID.",
            ToolAnnotations(readOnlyHint=False, destructiveHint=False, openWorldHint=False),
        ),
        (
            update_workspace_member_role,
            "update_workspace_member_role",
            "Update a workspace member's role. Requires admin scope, admin/owner role, and approval ID.",
            ToolAnnotations(readOnlyHint=False, destructiveHint=False, openWorldHint=False),
        ),
        (
            remove_workspace_member,
            "remove_workspace_member",
            "Remove a member from a workspace. Requires admin scope, admin/owner role, and approval ID.",
            ToolAnnotations(readOnlyHint=False, destructiveHint=True, openWorldHint=False),
        ),
        (
            list_agent_sessions,
            "list_agent_sessions",
            "List the authenticated user's agent sessions in a workspace without returning conversation messages or private context metadata.",
            ToolAnnotations(readOnlyHint=True, destructiveHint=False, openWorldHint=False),
        ),
        (
            create_agent_session,
            "create_agent_session",
            "Create an agent session in an authorized workspace. Requires write scope and member role.",
            ToolAnnotations(readOnlyHint=False, destructiveHint=False, openWorldHint=False),
        ),
        (
            send_agent_message,
            "send_agent_message",
            "Append a message to the authenticated user's workspace agent session. Requires write scope and member role.",
            ToolAnnotations(readOnlyHint=False, destructiveHint=False, openWorldHint=False),
        ),
        (
            decide_agent_approval,
            "decide_agent_approval",
            "Approve or reject a pending Human-in-the-Loop checkpoint in the authenticated user's agent session. Requires write scope and member role.",
            ToolAnnotations(readOnlyHint=False, destructiveHint=False, openWorldHint=False),
        ),
        (
            get_workspace_job_status,
            "get_workspace_job_status",
            "Poll status for an analysis job, PR review, or repository sync/reindex job scoped to an authorized workspace.",
            ToolAnnotations(readOnlyHint=True, destructiveHint=False, openWorldHint=False),
        ),
        (
            search_workspace_code,
            "search_workspace_code",
            "Run sub-15ms hybrid RRF code search (pgvector + tsvector + AST) across an indexed workspace repository. Read-only.",
            ToolAnnotations(readOnlyHint=True, destructiveHint=False, openWorldHint=False),
        ),
        (
            read_repository_file,
            "read_repository_file",
            "Read source code lines for an indexed file in an authorized workspace repository. Read-only.",
            ToolAnnotations(readOnlyHint=True, destructiveHint=False, openWorldHint=False),
        ),
        (
            list_workspace_projects,
            "list_workspace_projects",
            "List multi-repo projects in an authorized workspace with linked repositories and central document counts. Read-only.",
            ToolAnnotations(readOnlyHint=True, destructiveHint=False, openWorldHint=False),
        ),
        (
            list_project_documents,
            "list_project_documents",
            "List central project documents (PRD/BRD/specs) and extracted text previews for a workspace project. Read-only.",
            ToolAnnotations(readOnlyHint=True, destructiveHint=False, openWorldHint=False),
        ),
        (
            sync_all_jira_issues,
            "sync_all_jira_issues",
            "Auto-import new Jira tickets across all Jira spaces and refresh existing Jira-linked requirements. Requires write scope and member role.",
            ToolAnnotations(readOnlyHint=False, destructiveHint=False, openWorldHint=True),
        ),
        (
            get_workspace_pr_review,
            "get_workspace_pr_review",
            "Retrieve full details, grounded code_suggestions, and findings for a workspace PR review. Read-only.",
            ToolAnnotations(readOnlyHint=True, destructiveHint=False, openWorldHint=False),
        ),
    ]
    for fn, name, description, annotations in tool_specs:
        server.add_tool(
            fn,
            name=name,
            description=description,
            annotations=annotations,
        )
