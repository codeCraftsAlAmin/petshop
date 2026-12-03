"""All settings come from environment variables (or a local .env file)."""

from functools import lru_cache
from typing import Literal

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    environment: Literal["development", "test", "production"] = "development"
    # Peppers OTP and token hashes. Required (32+ random chars) in production.
    secret_key: str = "dev-only-secret-change-me-dev-only-secret"
    database_url: str = "sqlite+aiosqlite:///./data/petshop.db"
    # Empty means an in-memory store, which is fine for development and tests only.
    redis_url: str = ""
    # Comma separated list of exact browser origins allowed to call the API.
    cors_origins: str = "http://localhost:3000"
    frontend_url: str = ""
    # How many proxies in front of the API append to X-Forwarded-For (Vercel + Render = 2).
    trusted_proxy_count: int = 0

    session_ttl_seconds: int = 7 * 24 * 3600
    admin_session_ttl_seconds: int = 12 * 3600
    otp_ttl_seconds: int = 600
    otp_max_attempts: int = 5
    reset_ttl_seconds: int = 1800

    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from: str = "Petshop <no-reply@localhost>"

    cloudinary_cloud_name: str = ""
    cloudinary_api_key: str = ""
    cloudinary_api_secret: str = ""

    shop_name: str = "Petshop Sylhet"
    # International format without "+", for example 8801XXXXXXXXX.
    whatsapp_number: str = ""

    sentry_dsn: str = ""
    max_body_bytes: int = 256 * 1024

    @property
    def is_production(self) -> bool:
        return self.environment == "production"

    @property
    def origins(self) -> list[str]:
        return [o.strip().rstrip("/") for o in self.cors_origins.split(",") if o.strip()]

    @property
    def site_url(self) -> str:
        return (self.frontend_url or (self.origins[0] if self.origins else "")).rstrip("/")

    @property
    def cloudinary_enabled(self) -> bool:
        return bool(self.cloudinary_cloud_name and self.cloudinary_api_key and self.cloudinary_api_secret)

    @model_validator(mode="after")
    def check_production(self) -> "Settings":
        if not self.is_production:
            return self
        problems = []
        if len(self.secret_key) < 32 or self.secret_key.startswith("dev-only"):
            problems.append("SECRET_KEY must be a random string of at least 32 characters")
        if not self.redis_url:
            problems.append("REDIS_URL is required (sessions and rate limits live in Redis)")
        if not self.smtp_host:
            problems.append("SMTP_HOST is required (registration sends an email code)")
        if self.database_url.startswith("sqlite"):
            problems.append("DATABASE_URL must be PostgreSQL")
        if problems:
            raise ValueError("Unsafe production configuration: " + "; ".join(problems))
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
