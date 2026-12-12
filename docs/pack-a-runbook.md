# Pack A local runbook

## AI customer assistant (B1)

The Next.js server calls the Python AI service server-to-server. Keep the service URL and token out of browser code.

In `app/.env.local`:

```dotenv
AI_SERVICE_URL=http://localhost:8000
AI_SERVICE_TIMEOUT_MS=45000
AI_SERVICE_TOKEN=use-the-same-random-secret-as-the-python-service
```

In `ai-service/.env`:

```dotenv
ENVIRONMENT=development
AI_SERVICE_TOKEN=use-the-same-random-secret-as-the-next-app
NEXT_API_URL=http://localhost:3000
GEMINI_API_KEY=your-server-side-provider-key
```

The Next.js development server defaults to port `3000`. If you explicitly start it on another port (for example `3100`), change `NEXT_API_URL` in `ai-service/.env` to that exact origin.

Start the Python service in one terminal:

```powershell
cd ai-service
python -m pip install -e ".[dev]"
uvicorn app.main:app --reload --port 8000
```

Start the web app in a second terminal:

```powershell
cd app
npm ci
npm run dev
```

Open `http://localhost:3000`. AI Mode shows the server-side service health state. A healthy process with no configured LLM provider is not shown as online.

## Seller workflow and approval queue (B4, B7)

The seller copilot submits to `POST /api/run`. Runs and events are recorded in the database and reloaded through `GET /api/runs`. Editing and approval use the existing protected run endpoints. In development, operator routes are open when `OPERATOR_TOKEN` is unset. In production, set `OPERATOR_TOKEN`; the current demo workspace is not a substitute for merchant authentication.
