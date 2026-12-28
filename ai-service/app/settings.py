"""Configuration from environment variables (or .env files). Secrets never leave this module."""
from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=(".env", "../app/.env", "../app/.env.local"), extra="ignore", env_ignore_empty=True, populate_by_name=True)

    environment: str = Field(default="development", alias="ENVIRONMENT")

    # Shared secret with the Next.js app. Empty is allowed in development only.
    ai_service_token: str = Field(default="", alias="AI_SERVICE_TOKEN")

    gemini_api_key: str = Field(default="", alias="GEMINI_API_KEY")
    gemini_model: str = Field(default="gemini-3.5-flash-lite", alias="GEMINI_MODEL")

    openrouter_api_key: str = Field(default="", alias="OPENROUTER_API_KEY")
    openrouter_model: str = Field(default="openrouter/free", alias="OPENROUTER_MODEL")
    # Comma separated list of extra OpenRouter models to try if the first is unavailable.
    openrouter_fallback_models: str = Field(default="", alias="OPENROUTER_FALLBACK_MODELS")

    # Extra OpenAI-compatible providers (all have free tiers). A provider without a key is simply skipped.
    groq_api_key: str = Field(default="", alias="GROQ_API_KEY")
    groq_model: str = Field(default="llama-3.3-70b-versatile", alias="GROQ_MODEL")
    cerebras_api_key: str = Field(default="", alias="CEREBRAS_API_KEY")
    cerebras_model: str = Field(default="llama-3.3-70b", alias="CEREBRAS_MODEL")
    mistral_api_key: str = Field(default="", alias="MISTRAL_API_KEY")
    mistral_model: str = Field(default="mistral-small-latest", alias="MISTRAL_MODEL")

    cf_account_id: str = Field(default="", alias="CF_ACCOUNT_ID")
    cf_api_token: str = Field(default="", alias="CF_API_TOKEN")
    cf_model: str = Field(default="@cf/meta/llama-3.3-70b-instruct-fp8-fast", alias="CF_MODEL")

    # Order in which providers are tried, e.g. "gemini,groq,cerebras,mistral,openrouter".
    llm_providers: str = Field(default="gemini,groq,cerebras,mistral,openrouter,cloudflare", alias="LLM_PROVIDERS")
    # After a provider is rate limited or down, skip it this many seconds so users do not wait for it again.
    provider_cooldown_s: float = Field(default=45.0, alias="LLM_COOLDOWN_S")

    # Where the Next.js app (catalog, rules, orders) lives.
    next_api_url: str = Field(default="http://localhost:3000", alias="NEXT_API_URL")
    cors_origins: str = Field(default="http://localhost:3000,http://127.0.0.1:3000", alias="AI_SERVICE_CORS_ORIGINS")

    # Answer simple product searches with our own model before calling an LLM.
    local_nlu: bool = Field(default=True, alias="LOCAL_NLU")

    request_timeout_s: float = 30.0
    max_retry_wait_s: float = 20.0
    agent_max_steps: int = 6
    tool_timeout_s: float = 10.0

    @property
    def provider_order(self) -> list[str]:
        return [p.strip().lower() for p in self.llm_providers.split(",") if p.strip()]

    @property
    def openrouter_fallbacks(self) -> list[str]:
        return [m.strip() for m in self.openrouter_fallback_models.split(",") if m.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
