from functools import lru_cache
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    service_name: str = "learner-model"
    port: int = 8091
    database_url: SecretStr
    nats_url: str = "nats://localhost:4222"
    jwks_url: str = "http://localhost:8080/api/identity/v1/.well-known/jwks.json"
    jwt_issuer: str = "bislama-learn-identity"
    jwt_audience: str = "bislama-learn"
    internal_api_token: SecretStr
    fsrs_desired_retention: float = Field(0.9, gt=0, lt=1)
    fsrs_enable_fuzz: bool = True
    default_timezone: str = "Asia/Ho_Chi_Minh"
    log_level: str = "INFO"
    otel_exporter_otlp_endpoint: str | None = None
    otel_service_name: str = "learner-model"

    @field_validator("internal_api_token")
    @classmethod
    def require_internal_secret(cls, token: SecretStr) -> SecretStr:
        if not token.get_secret_value().strip():
            raise ValueError("INTERNAL_API_TOKEN is required")
        return token

    @field_validator("default_timezone")
    @classmethod
    def require_timezone(cls, value: str) -> str:
        try:
            ZoneInfo(value)
        except ZoneInfoNotFoundError as exc:
            raise ValueError("DEFAULT_TIMEZONE must be an IANA timezone") from exc
        return value

    @property
    def async_database_url(self) -> str:
        url = self.database_url.get_secret_value()
        if url.startswith(("postgresql://", "postgres://")):
            return "postgresql+asyncpg://" + url.split("://", 1)[1]
        return url


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]  # Required fields are provided by the environment.
