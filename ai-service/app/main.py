"""FastAPI service. The Next.js app calls it server-side; provider keys never leave this process."""
import hmac
from contextlib import asynccontextmanager
from uuid import uuid4

import httpx
from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, RedirectResponse

from app.agent import ShoppingAgent
from app.errors import ProviderError
from app.nlu.responder import answer_locally
from app.providers.gemini import GeminiProvider
from app.providers.openrouter import OpenRouterProvider
from app.providers.router import ProviderRouter
from app.schemas import (
    AgentRunRequest,
    AgentRunResponse,
    ChatRequest,
    ChatResponse,
    Message,
    SessionCreateRequest,
    SessionMemory,
    SessionResponse,
)
from app.sessions import SessionStore
from app.settings import Settings, get_settings
from app.tools import CatalogClient, HttpCatalog

HTTP_STATUS = {"rate_limited": 429, "timeout": 504, "unavailable": 503, "auth": 500, "bad_request": 502}


def build_router(settings: Settings, client: httpx.AsyncClient) -> ProviderRouter:
    providers = []
    for name in settings.provider_order:
        if name == "gemini" and settings.gemini_api_key:
            providers.append(GeminiProvider(settings.gemini_api_key, settings.gemini_model, client, settings.request_timeout_s))
        elif name == "openrouter" and settings.openrouter_api_key:
            providers.append(OpenRouterProvider(settings.openrouter_api_key, settings.openrouter_model, client, settings.openrouter_fallbacks, settings.request_timeout_s))
    return ProviderRouter(providers, max_wait_s=settings.max_retry_wait_s)


def create_app(settings: Settings | None = None, router: ProviderRouter | None = None, catalog: CatalogClient | None = None) -> FastAPI:
    settings = settings or get_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        client = httpx.AsyncClient()
        app.state.router = router or build_router(settings, client)
        app.state.catalog = catalog or HttpCatalog(settings.next_api_url, client, settings.tool_timeout_s)
        app.state.sessions = SessionStore()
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
        return {"status": "ok", "providers": [*app.state.router.names, *(["local-nlu"] if settings.local_nlu else [])], "environment": settings.environment}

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
        if "context" not in req.model_fields_set:
            context = req.context.model_copy(update={
                "budget_cents": session.memory.budget_cents,
                "preferred_categories": session.memory.preferred_categories,
                "preferred_brands": session.memory.preferred_brands,
            })
        session.memory = SessionMemory(
            budget_cents=context.budget_cents,
            preferred_categories=context.preferred_categories,
            preferred_brands=context.preferred_brands,
        )
        if settings.local_nlu:
            budget = context.budget_cents / 100 if context.budget_cents is not None else req.max_budget_dollars
            local = await answer_locally(req.message, app.state.catalog, budget, session_id, bool(app.state.router.names))
            if local is not None:
                return local
            if not app.state.router.names:  # nothing else can answer: let the web app use its own fallback
                raise HTTPException(503, "no language model is configured")
        agent = ShoppingAgent(app.state.router, app.state.catalog, settings.agent_max_steps, settings.tool_timeout_s)
        return await agent.run(req.message, clean, req.max_budget_dollars, context, session_id)

    return app


app = create_app() if __name__ != "__main__" else None
