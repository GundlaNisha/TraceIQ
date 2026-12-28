import os
from pydantic import AliasChoices, Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_env = os.getenv("ENVIRONMENT", os.getenv("APP_ENV", "development")).lower()


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(
            ".env",
            f".env.{_env}",
            ".env.local",
        ),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Environment & Observability
    environment: str = _env
    log_level: str = "INFO"
    log_format: str = ""  # "json" | "text" (defaults to json in production)
    sentry_dsn: str = ""
    otel_exporter_otlp_endpoint: str = ""

    # Database
    database_url: str = ""
    run_migrations_on_startup: bool | None = None
    db_pool_size: int = Field(default=5, ge=1, le=50)
    db_max_overflow: int = Field(default=10, ge=0, le=50)
    db_pool_timeout: int = Field(default=30, ge=1, le=120)
    db_pool_recycle: int = Field(default=300, ge=30, le=3600)
    db_statement_timeout_ms: int = Field(default=30_000, ge=0, le=600_000)
    db_worker_statement_timeout_ms: int = Field(default=120_000, ge=0, le=900_000)

    # Redis
    redis_url: str = "redis://localhost:6379/0"

    # Neon Object Storage (S3-compatible)
    object_storage_access_key_id: str = Field(
        default="",
        validation_alias=AliasChoices(
            "AWS_ACCESS_KEY_ID", "NEON_STORAGE_ACCESS_KEY_ID"
        ),
    )
    object_storage_secret_access_key: str = Field(
        default="",
        validation_alias=AliasChoices(
            "AWS_SECRET_ACCESS_KEY", "NEON_STORAGE_SECRET_ACCESS_KEY"
        ),
    )
    object_storage_bucket_name: str = Field(
        default="",
        validation_alias=AliasChoices(
            "NEON_STORAGE_BUCKET_NAME", "OBJECT_STORAGE_BUCKET_NAME"
        ),
    )
    object_storage_endpoint_url: str = Field(
        default="",
        validation_alias=AliasChoices(
            "AWS_ENDPOINT_URL_S3", "NEON_STORAGE_ENDPOINT_URL"
        ),
    )
    object_storage_region: str = Field(
        default="", validation_alias=AliasChoices("AWS_REGION", "NEON_STORAGE_REGION")
    )

    # AI & Embeddings Multi-Provider Architecture (Gemini, NVIDIA Build, Groq)
    openai_api_key: str = ""
    openai_api_base: str = ""
    gemini_api_key: str = ""
    gemini_model: str = "gemini/gemini-3.5-flash-lite"
    google_api_key: str = ""

    # NVIDIA Build (https://integrate.api.nvidia.com/v1)
    nvidia_api_key: str = ""
    nvidia_base_url: str = "https://integrate.api.nvidia.com/v1"
    nvidia_model: str = "openai/z-ai/glm-5.3-flash"

    # Groq (https://api.groq.com/openai/v1)
    groq_api_key: str = ""
    groq_model: str = "groq/openai/gpt-oss-120b"

    # Multi-Provider Routing Strategy ("round_robin" or "priority")
    ai_strategy: str = "round_robin"
    ai_provider_order: str = "gemini,nvidia,groq"
    ai_provider_cooldown_seconds: int = 60
    ai_structured_max_tokens: int = Field(default=4096, ge=512, le=8192)

    llm_base_url: str = ""
    llm_model: str = ""
    embedding_model: str = ""
    embedding_dimensions: int = 384

    # AI usage & cost tracking
    ai_usage_tracking_enabled: bool = True
    # JSON map: {"provider/model": {"input_per_1m": 0.15, "output_per_1m": 0.75}}
    ai_price_overrides: str = ""

    # Auth
    clerk_secret_key: str = ""
    clerk_publishable_key: str = ""
    clerk_jwks_url: str = ""
    clerk_jwt_issuer: str = ""
    clerk_webhook_secret: str = ""

    # GitHub App
    github_app_id: str = ""
    github_app_name: str = "traceiq-official"
    github_private_key: str = ""
    github_webhook_secret: str = ""

    # Jira OAuth 2.0 (3LO) & Encryption
    jira_oauth_client_id: str = ""
    jira_oauth_client_secret: str = ""
    jira_oauth_redirect_uri: str = ""
    public_backend_url: str = ""
    credential_encryption_key: str = ""

    # MCP OAuth resource server
    mcp_server_enabled: bool = False
    mcp_oauth_issuer: str = ""
    mcp_oauth_jwks_url: str = ""
    mcp_oauth_signing_key: str = ""
    mcp_oauth_signing_key_id: str = ""
    mcp_resource_url: str = ""
    mcp_access_token_ttl_seconds: int = 900

    # Deployment & Edge Controls
    frontend_url: str = ""
    # Comma-separated list or JSON array of allowed CORS origins
    allowed_origins: str | list[str] = []
    rate_limit_enabled: bool = True
    rate_limit_api_per_minute: int = Field(default=120, ge=10, le=10000)
    rate_limit_ai_per_minute: int = Field(default=30, ge=5, le=2000)
    rate_limit_webhook_per_minute: int = Field(default=180, ge=10, le=10000)
    trust_proxy_headers: bool = False

    # Snapshot storage — path where repo tarballs are written by repo_sync
    snapshot_dir: str = "data/snapshots"
    allow_local_snapshot_storage: bool = False

    # Celery & Background Task Execution Mode
    use_celery: bool = False
    celery_always_eager: bool | None = None
    celery_task_soft_time_limit: int = 600  # 10 min warning
    celery_task_time_limit: int = 900  # 15 min hard kill
    celery_task_max_retries: int = 3
    celery_stale_reap_interval_seconds: int = 300  # 5 min
    stale_analysis_job_minutes: int = 25
    stale_pr_review_minutes: int = 25
    stale_sync_minutes: int = 30

    @property
    def should_run_migrations_on_startup(self) -> bool:
        """Whether FastAPI lifespan runs Alembic upgrade head automatically."""
        if self.run_migrations_on_startup is not None:
            return self.run_migrations_on_startup
        return True

    @property
    def is_celery_eager(self) -> bool:
        """Resolve eager execution from explicit settings or the USE_CELERY switch."""
        if self.celery_always_eager is not None:
            return self.celery_always_eager
        return not self.use_celery

    def validate_worker_production_config(self) -> None:
        if self.environment.lower() != "production":
            return

        required = {
            "DATABASE_URL": self.database_url,
            "GITHUB_APP_ID": self.github_app_id,
            "GITHUB_PRIVATE_KEY": self.github_private_key,
            "CREDENTIAL_ENCRYPTION_KEY": self.credential_encryption_key,
        }
        storage_values = (
            self.object_storage_access_key_id,
            self.object_storage_secret_access_key,
            self.object_storage_bucket_name,
            self.object_storage_endpoint_url,
            self.object_storage_region,
        )
        if not self.allow_local_snapshot_storage:
            required.update(
                {
                    "AWS_ACCESS_KEY_ID": self.object_storage_access_key_id,
                    "AWS_SECRET_ACCESS_KEY": self.object_storage_secret_access_key,
                    "NEON_STORAGE_BUCKET_NAME": self.object_storage_bucket_name,
                    "AWS_ENDPOINT_URL_S3": self.object_storage_endpoint_url,
                    "AWS_REGION": self.object_storage_region,
                }
            )
        elif any(storage_values) and not all(storage_values):
            required["Complete Neon Object Storage configuration"] = ""
        if not any(
            (
                self.openai_api_key,
                self.gemini_api_key,
                self.google_api_key,
                self.groq_api_key,
                self.nvidia_api_key,
            )
        ):
            required["AI_PROVIDER_API_KEY"] = ""

        missing = [name for name, value in required.items() if not value]
        if self.use_celery and not self.is_celery_eager:
            if not self.redis_url:
                missing.append("REDIS_URL")
            redis_is_private_compose_service = self.redis_url.startswith(
                "redis://redis:6379/"
            )
            if (
                not self.redis_url.startswith("rediss://")
                and not redis_is_private_compose_service
            ):
                missing.append(
                    "REDIS_URL using TLS (rediss://) or the private Compose Redis service"
                )
        if (
            self.object_storage_endpoint_url
            and not self.object_storage_endpoint_url.startswith("https://")
        ):
            missing.append("AWS_ENDPOINT_URL_S3 using HTTPS")
        if missing:
            raise RuntimeError(
                "Production worker configuration is incomplete: " + ", ".join(missing)
            )

    def validate_api_production_config(self) -> None:
        if self.environment.lower() != "production":
            return

        self.validate_worker_production_config()
        required = {
            "CLERK_SECRET_KEY": self.clerk_secret_key,
            "CLERK_PUBLISHABLE_KEY": self.clerk_publishable_key,
            "CLERK_JWKS_URL": self.clerk_jwks_url,
            "CLERK_JWT_ISSUER": self.clerk_jwt_issuer,
            "CLERK_WEBHOOK_SECRET": self.clerk_webhook_secret,
            "GITHUB_WEBHOOK_SECRET": self.github_webhook_secret,
            "FRONTEND_URL": self.frontend_url,
        }
        if not self.frontend_url.startswith("https://"):
            required["FRONTEND_URL using HTTPS"] = ""
        if self.clerk_jwks_url and not self.clerk_jwks_url.startswith("https://"):
            required["CLERK_JWKS_URL using HTTPS"] = ""
        if self.clerk_jwt_issuer and not self.clerk_jwt_issuer.startswith("https://"):
            required["CLERK_JWT_ISSUER using HTTPS"] = ""
        if not self.allowed_origins or any(
            not origin.startswith("https://") for origin in self.allowed_origins
        ):
            required["ALLOWED_ORIGINS containing HTTPS origins"] = ""
        if self.mcp_server_enabled:
            required.update(
                {
                    "MCP_OAUTH_ISSUER": self.mcp_oauth_issuer,
                    "MCP_OAUTH_JWKS_URL": self.mcp_oauth_jwks_url,
                    "MCP_OAUTH_SIGNING_KEY": self.mcp_oauth_signing_key,
                    "MCP_OAUTH_SIGNING_KEY_ID": self.mcp_oauth_signing_key_id,
                    "MCP_RESOURCE_URL": self.mcp_resource_url,
                }
            )
            if any(
                not url.startswith("https://")
                for url in (
                    self.mcp_oauth_issuer,
                    self.mcp_oauth_jwks_url,
                    self.mcp_resource_url,
                )
                if url
            ):
                required["MCP OAuth URLs using HTTPS"] = ""
        missing = [name for name, value in required.items() if not value]
        if missing:
            raise RuntimeError(
                "Production API configuration is incomplete: " + ", ".join(missing)
            )

    @field_validator("database_url", mode="after")
    @classmethod
    def normalize_database_url(cls, v: str) -> str:
        if not v:
            return v
        # Ensure driver is specified for SQLAlchemy async engine
        if v.startswith("postgres://"):
            return v.replace("postgres://", "postgresql+asyncpg://", 1)
        if v.startswith("postgresql://") and not v.startswith("postgresql+"):
            return v.replace("postgresql://", "postgresql+asyncpg://", 1)
        return v

    @field_validator("allowed_origins", mode="after")
    @classmethod
    def assemble_cors_origins(cls, v: str | list[str]) -> list[str]:
        if isinstance(v, str):
            v_stripped = v.strip()
            if v_stripped.startswith("[") and v_stripped.endswith("]"):
                import json

                try:
                    parsed = json.loads(v_stripped)
                    if isinstance(parsed, list):
                        return [str(item).strip() for item in parsed if item]
                except Exception:
                    pass
            return [i.strip() for i in v_stripped.split(",") if i.strip()]
        elif isinstance(v, list):
            return [str(i).strip() for i in v if i]
        return []


settings = Settings()
if settings.gemini_api_key and "GEMINI_API_KEY" not in os.environ:
    os.environ["GEMINI_API_KEY"] = settings.gemini_api_key
if settings.google_api_key and "GOOGLE_API_KEY" not in os.environ:
    os.environ["GOOGLE_API_KEY"] = settings.google_api_key
if settings.groq_api_key and "GROQ_API_KEY" not in os.environ:
    os.environ["GROQ_API_KEY"] = settings.groq_api_key
if settings.nvidia_api_key and "NVIDIA_API_KEY" not in os.environ:
    os.environ["NVIDIA_API_KEY"] = settings.nvidia_api_key
