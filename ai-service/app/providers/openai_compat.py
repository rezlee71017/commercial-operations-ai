"""One adapter for every OpenAI-compatible chat API with tool calling (Groq, Cerebras, Mistral, ...).

Adding another provider is a settings change, not new code: a name, a base URL, a key and a model.
Free-tier model names change over time; each one can be overridden with an environment variable.
"""
import httpx

from app.providers.base import post_json
from app.providers.openrouter import build_payload, parse_response
from app.schemas import ChatRequest, ChatResponse


class OpenAICompatProvider:
    def __init__(self, name: str, api_key: str, model: str, client: httpx.AsyncClient, base_url: str, timeout_s: float = 30.0):
        self.name, self.api_key, self.model, self.client = name, api_key, model, client
        self.base_url, self.timeout_s = base_url.rstrip("/"), timeout_s

    async def chat(self, req: ChatRequest) -> ChatResponse:
        data = await post_json(
            self.client,
            self.name,
            f"{self.base_url}/chat/completions",
            {"Content-Type": "application/json", "Authorization": f"Bearer {self.api_key}"},
            build_payload(req, self.model, []),
            self.timeout_s,
        )
        return parse_response(data, self.name, self.model)
