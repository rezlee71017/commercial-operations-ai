"""Provider-neutral API contracts. FastAPI exposes these models as OpenAPI schemas."""
from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

CatalogId = Annotated[str, Field(min_length=1, max_length=64, pattern=r"^[A-Za-z0-9._:-]+$")]
PreferenceText = Annotated[str, Field(min_length=1, max_length=80)]


class ToolCall(BaseModel):
    id: str
    name: str
    args: dict[str, Any] = Field(default_factory=dict)


class Message(BaseModel):
    role: Literal["user", "assistant", "tool"]
    content: str | None = None
    tool_calls: list[ToolCall] = Field(default_factory=list)
    tool_call_id: str | None = None
    name: str | None = None
    provider_data: dict[str, Any] | None = None


class ToolSpec(BaseModel):
    name: str
    description: str
    parameters: dict[str, Any]


class Attempt(BaseModel):
    provider: str
    ok: bool
    error_kind: str | None = None


class ToolTrace(BaseModel):
    tool: str
    inputs: dict[str, Any] = Field(default_factory=dict)
    result_summary: str
    product_ids: list[str] = Field(default_factory=list)
    ok: bool = True


class ChatRequest(BaseModel):
    system: str = ""
    messages: list[Message]
    tools: list[ToolSpec] = Field(default_factory=list)
    temperature: float = 0.0
    provider: str | None = None


class ChatResponse(BaseModel):
    text: str | None = None
    tool_calls: list[ToolCall] = Field(default_factory=list)
    provider: str
    model: str | None = None
    attempts: list[Attempt] = Field(default_factory=list)
    provider_data: dict[str, Any] | None = None
    tool_trace: list[ToolTrace] = Field(default_factory=list)


class CartContextItem(BaseModel):
    model_config = ConfigDict(extra="forbid")
    product_id: CatalogId
    qty: int = Field(ge=1, le=99)


class AssistantContext(BaseModel):
    """Only user-stated preferences and catalog identifiers are accepted from browsers."""
    model_config = ConfigDict(extra="forbid")
    budget_cents: int | None = Field(default=None, ge=1, le=100_000_000)
    preferred_categories: list[PreferenceText] = Field(default_factory=list, max_length=10)
    preferred_brands: list[PreferenceText] = Field(default_factory=list, max_length=10)
    product_id: CatalogId | None = None
    cart: list[CartContextItem] = Field(default_factory=list, max_length=20)
    viewed_ids: list[CatalogId] = Field(default_factory=list, max_length=20)
    compared_ids: list[CatalogId] = Field(default_factory=list, max_length=10)
    rejected_product_ids: list[CatalogId] = Field(default_factory=list, max_length=20)
    shown_product_ids: list[CatalogId] = Field(default_factory=list, max_length=20)
    scenario: str | None = Field(default=None, max_length=80, pattern=r"^[A-Za-z0-9_-]+$")

    @model_validator(mode="after")
    def validate_total_identifiers(self) -> "AssistantContext":
        count = len(self.cart) + len(self.viewed_ids) + len(self.compared_ids) + int(self.product_id is not None)
        if count > 50:
            raise ValueError("context may contain at most 50 product identifiers")
        return self


class ProductCard(BaseModel):
    """Real catalog facts only. Prices are integer cents from the server catalog."""
    model_config = ConfigDict(extra="forbid")
    id: CatalogId
    name: str = Field(min_length=1, max_length=200)
    price_cents: int = Field(ge=0, le=100_000_000)
    stock: int = Field(ge=0, le=1_000_000)
    in_stock: bool


class SessionMemory(BaseModel):
    model_config = ConfigDict(extra="forbid")
    budget_cents: int | None = Field(default=None, ge=1, le=100_000_000)
    preferred_categories: list[PreferenceText] = Field(default_factory=list, max_length=10)
    preferred_brands: list[PreferenceText] = Field(default_factory=list, max_length=10)
    excluded_product_ids: list[CatalogId] = Field(default_factory=list, max_length=20)
    excluded_terms: list[PreferenceText] = Field(default_factory=list, max_length=10)
    last_proposal_ids: list[CatalogId] = Field(default_factory=list, max_length=20)
    last_max_price_cents: int | None = Field(default=None, ge=1, le=100_000_000)
    last_refinement: Literal["cheaper", "without", "else", "bigger"] | None = None


class SessionCreateRequest(BaseModel):
    session_id: str | None = Field(default=None, min_length=1, max_length=80, pattern=r"^[A-Za-z0-9._:-]+$")


class SessionResponse(BaseModel):
    session_id: str
    memory: SessionMemory
    created: bool


class AgentRunRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    session_id: str | None = Field(default=None, min_length=1, max_length=80, pattern=r"^[A-Za-z0-9._:-]+$")
    message: str = Field(min_length=1, max_length=2000)
    history: list[Message] = Field(default_factory=list, max_length=12)

    @field_validator("history")
    @classmethod
    def validate_history_content(cls, history: list[Message]) -> list[Message]:
        if any(message.content is not None and len(message.content) > 2000 for message in history):
            raise ValueError("history message content must be at most 2000 characters")
        return history
    context: AssistantContext = Field(default_factory=AssistantContext)
    # Backward compatibility for existing callers. New callers use integer budget_cents in context.
    max_budget_dollars: float | None = Field(default=None, gt=0, le=1_000_000)


class AgentStep(BaseModel):
    kind: Literal["model", "tool"]
    detail: str
    ok: bool = True


class AgentRunResponse(BaseModel):
    status: Literal["answered", "step_limit", "failed"]
    answer: str
    steps: list[AgentStep]
    provider: str | None = None
    session_id: str | None = None
    tool_trace: list[ToolTrace] = Field(default_factory=list)
    recommended_product_ids: list[str] = Field(default_factory=list)
    # llm = a configured provider answered; deterministic = local catalog rules, no model call.
    answer_path: Literal["llm", "deterministic"] = "llm"
    cards: list[ProductCard] = Field(default_factory=list)
    actions: list[dict[str, Any]] = Field(default_factory=list)


class ServiceStatus(BaseModel):
    status: Literal["ok"] = "ok"
    llm_providers: list[str] = Field(default_factory=list)
    deterministic_fallback: bool = True
    last_answer_path: Literal["llm", "deterministic"] | None = None
