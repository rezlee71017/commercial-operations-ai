"""FastAPI service. The Next.js app calls it server-side; provider keys never leave this process."""
import hmac
from contextlib import asynccontextmanager
from uuid import uuid4

import httpx
from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, RedirectResponse

import json
from app.usage import USAGE_PATH
from app.agent import ShoppingAgent
from app.analytics import AnalystRequest, AnalyticsRequest, analyze
from app.errors import ProviderError
from app.nlu.responder import answer_locally
from app.providers.gemini import GeminiProvider
from app.providers.openai_compat import OpenAICompatProvider
from app.providers.openrouter import OpenRouterProvider
from app.providers.router import ProviderRouter
from app.context_policy import apply_session_refinement
from app.schemas import (
    AgentRunRequest,
    AgentRunResponse,
    ChatRequest,
    ChatResponse,
    Message,
    ServiceStatus,
    SessionCreateRequest,
    SessionMemory,
    SessionResponse,
)
from app.sessions import SessionStore
from app.settings import Settings, get_settings
from app.tools import CatalogClient, HttpCatalog

HTTP_STATUS = {"rate_limited": 429, "timeout": 504, "unavailable": 503, "auth": 500, "bad_request": 502}


# name -> (base URL, settings attribute with the key, settings attribute with the model)
OPENAI_COMPATIBLE = {
    "groq": ("https://api.groq.com/openai/v1", "groq_api_key", "groq_model"),
    "mistral": ("https://api.mistral.ai/v1", "mistral_api_key", "mistral_model"),
}


def build_router(settings: Settings, client: httpx.AsyncClient) -> ProviderRouter:
    providers = []
    for name in settings.provider_order:
        if name == "gemini" and settings.gemini_api_key:
            providers.append(GeminiProvider(settings.gemini_api_key, settings.gemini_model, client, settings.request_timeout_s))
        elif name == "openrouter" and settings.openrouter_api_key:
            providers.append(OpenRouterProvider(settings.openrouter_api_key, settings.openrouter_model, client, settings.openrouter_fallbacks, settings.request_timeout_s))
        elif name in OPENAI_COMPATIBLE:
            base_url, key_attr, model_attr = OPENAI_COMPATIBLE[name]
            key = getattr(settings, key_attr)
            if key:
                providers.append(OpenAICompatProvider(name, key, getattr(settings, model_attr), client, base_url, settings.request_timeout_s))
    if settings.cf_account_id and settings.cf_api_token and "cloudflare" in settings.provider_order:
        url = f"https://api.cloudflare.com/client/v4/accounts/{settings.cf_account_id}/ai/v1"
        providers.append(OpenAICompatProvider("cloudflare", settings.cf_api_token, settings.cf_model, client, url, settings.request_timeout_s))
    return ProviderRouter(providers, max_wait_s=settings.max_retry_wait_s, cooldown_s=settings.provider_cooldown_s, usage_path=USAGE_PATH)


def create_app(settings: Settings | None = None, router: ProviderRouter | None = None, catalog: CatalogClient | None = None) -> FastAPI:
    settings = settings or get_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        client = httpx.AsyncClient()
        app.state.router = router or build_router(settings, client)
        app.state.catalog = catalog or HttpCatalog(settings.next_api_url, client, settings.tool_timeout_s)
        app.state.sessions = SessionStore()
        app.state.last_answer_path = None
        yield
        await client.aclose()

    app = FastAPI(title="Rezalee AI service", version="0.2.0", lifespan=lifespan)
    origins = [origin.strip() for origin in settings.cors_origins.split(",") if origin.strip()]
    if origins:
        app.add_middleware(
            CORSMiddleware,
            allow_origins=origins,
            allow_credentials=False,
            allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
            allow_headers=["Content-Type", "X-Internal-Token"],
        )

    def require_token(x_internal_token: str | None = Header(default=None)) -> None:
        expected = settings.ai_service_token
        if not expected:
            if settings.environment == "production":
                raise HTTPException(503, "AI_SERVICE_TOKEN is not set")
            return
        if not x_internal_token or not hmac.compare_digest(x_internal_token, expected):
            raise HTTPException(401, "invalid token")

    @app.exception_handler(ProviderError)
    async def provider_error(_, e: ProviderError):
        return JSONResponse({"error": e.kind, "message": e.public_message}, status_code=HTTP_STATUS[e.kind])

    @app.get("/", include_in_schema=False)
    async def root():
        return RedirectResponse(url="/docs", status_code=307)

    @app.get("/health")
    async def health():
        return {"status": "ok", "providers": [*app.state.router.names, *(["local-nlu"] if settings.local_nlu else [])], "cooling_down": app.state.router.cooling_down, "environment": settings.environment}

    @app.get("/v1/status", response_model=ServiceStatus)
    async def service_status():
        return ServiceStatus(
            llm_providers=list(app.state.router.names),
            deterministic_fallback=True,
            last_answer_path=app.state.last_answer_path,
        )

    @app.post("/v1/analytics", dependencies=[Depends(require_token)])
    def analytics(req: AnalyticsRequest):
        return analyze(req)

    @app.post("/v1/analyst", dependencies=[Depends(require_token)])
    async def analyst(req: AnalystRequest):
        facts = analyze(req.data)
        facts.get("customers", {}).pop("points", None)
        facts["daily"] = facts.get("daily", [])[-14:]
        system = ("You are a store analyst. Answer in plain English, under 150 words, using only the numbers in the JSON. "
                  "Money fields are cents; convert to dollars. Customers are simulated, say so if you mention them. "
                  "If the data cannot answer the question, say what is missing. End with one suggested action.")
        try:
            res = await app.state.router.chat(ChatRequest(system=system, messages=[Message(role="user", content=f"{json.dumps(facts)}\n\nQuestion: {req.question}")]))
        except ProviderError as e:
            raise HTTPException(503, f"{e.public_message} ({e.provider}: {e.kind})")
        return {"answer": res.text or "No answer.", "provider": res.provider}

    @app.post("/v1/chat", response_model=ChatResponse, dependencies=[Depends(require_token)])
    async def chat(req: ChatRequest):
        # The response schema always includes tool_trace, even for direct provider chat calls.
        return await app.state.router.chat(req)

    @app.post("/v1/sessions", response_model=SessionResponse, dependencies=[Depends(require_token)])
    async def create_session(req: SessionCreateRequest):
        session_id = req.session_id or f"session-{uuid4().hex}"
        record, created = app.state.sessions.get_or_create(session_id)
        return SessionResponse(session_id=record.session_id, memory=record.memory, created=created)

    @app.get("/v1/sessions/{session_id}", response_model=SessionResponse, dependencies=[Depends(require_token)])
    async def get_session(session_id: str):
        record = app.state.sessions.get(session_id)
        if record is None:
            raise HTTPException(404, "session not found")
        return SessionResponse(session_id=record.session_id, memory=record.memory, created=False)

    @app.put("/v1/sessions/{session_id}/memory", response_model=SessionResponse, dependencies=[Depends(require_token)])
    async def update_memory(session_id: str, memory: SessionMemory):
        record = app.state.sessions.set_memory(session_id, memory)
        return SessionResponse(session_id=record.session_id, memory=record.memory, created=False)

    @app.delete("/v1/sessions/{session_id}/memory", response_model=SessionResponse, dependencies=[Depends(require_token)])
    async def clear_memory(session_id: str):
        record = app.state.sessions.clear_memory(session_id)
        if record is None:
            raise HTTPException(404, "session not found")
        return SessionResponse(session_id=record.session_id, memory=record.memory, created=False)

    @app.post("/v1/agent/run", response_model=AgentRunResponse, dependencies=[Depends(require_token)])
    async def agent_run(req: AgentRunRequest):
        clean = [Message(role=m.role, content=m.content) for m in req.history if m.role in ("user", "assistant") and m.content]
        session_id = req.session_id or f"session-{uuid4().hex}"
        session, _ = app.state.sessions.get_or_create(session_id)
        context = req.context
        memory = session.memory
        if "context" not in req.model_fields_set:
            context = req.context.model_copy(update={
                "budget_cents": memory.budget_cents,
                "preferred_categories": memory.preferred_categories,
                "preferred_brands": memory.preferred_brands,
            })
        shown, rejected, budget_cents, terms, kind = apply_session_refinement(
            req.message,
            context.scenario,
            list(context.shown_product_ids),
            list(context.rejected_product_ids) + list(memory.excluded_product_ids),
            context.budget_cents if context.budget_cents is not None else memory.budget_cents,
            list(memory.last_proposal_ids),
            memory.last_max_price_cents,
            list(memory.excluded_terms),
        )
        if terms:
            try:
                catalog_items = await app.state.catalog.products()
            except Exception:
                catalog_items = []
            lowered = [term.lower() for term in terms]
            for item in catalog_items:
                blob = " ".join(str(item.get(key) or "") for key in ("name", "brand", "kind", "category")).lower()
                if any(term in blob for term in lowered) and isinstance(item.get("id"), str) and item["id"] not in rejected:
                    rejected.append(item["id"])
        context = context.model_copy(update={
            "budget_cents": budget_cents,
            "shown_product_ids": shown[:20],
            "rejected_product_ids": rejected[:20],
            "preferred_categories": context.preferred_categories or memory.preferred_categories,
            "preferred_brands": context.preferred_brands or memory.preferred_brands,
        })
        if settings.local_nlu and context.scenario != "agent":
            budget = context.budget_cents / 100 if context.budget_cents is not None else req.max_budget_dollars
            local = await answer_locally(req.message, app.state.catalog, budget, session_id, bool(app.state.router.names))
            if local is not None:
                app.state.last_answer_path = "deterministic"
                _remember(session_id, context, terms, kind, local)
                return local
            if not app.state.router.names:  # nothing else can answer: let the web app use its own fallback
                raise HTTPException(503, "no language model is configured")
        agent = ShoppingAgent(app.state.router, app.state.catalog, settings.agent_max_steps, settings.tool_timeout_s)
        result = await agent.run(req.message, clean, req.max_budget_dollars, context, session_id)
        app.state.last_answer_path = result.answer_path
        _remember(session_id, context, terms, kind, result)
        return result

    def _remember(session_id: str, context, terms: list[str], kind: str | None, result: AgentRunResponse) -> None:
        prices = [card.price_cents for card in result.cards]
        app.state.sessions.set_memory(session_id, SessionMemory(
            budget_cents=context.budget_cents,
            preferred_categories=context.preferred_categories,
            preferred_brands=context.preferred_brands,
            excluded_product_ids=context.rejected_product_ids,
            excluded_terms=terms,
            last_proposal_ids=result.recommended_product_ids[:20],
            last_max_price_cents=max(prices) if prices else None,
            last_refinement=kind if kind in ("cheaper", "without", "else", "bigger") else None,
        ))

    return app


app = create_app() if __name__ != "__main__" else None
