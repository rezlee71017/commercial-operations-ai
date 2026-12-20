# Deploying Rezalee live (free, no card, no phone)

## Where things stand (2026-12-20)
- Vercel: sign-up asks for a phone code that does not reach Iran, so it is out.
- Render: the Render API refused to create a service without a payment card (HTTP 402). `render.yaml` stays in the repo as an option if you ever add a card; note Render's free plan gives only 750 hours a month shared by all free services, so two always-on services do not fit.
- Chosen path: **Hugging Face Spaces** (free Docker hosting, email sign-up) for the site and the AI service, **Supabase** for the database. This path has NOT been run yet. It also depends on huggingface.co being reachable from your network; open it first and check you can sign up.
- If it is not reachable, use the demo-day fallback at the end of this file.

| Piece | Host |
|---|---|
| Website + API (`app/`, Next.js) | Hugging Face Space "rezalee-store" |
| AI service (`ai-service/`, FastAPI) | Hugging Face Space "rezalee-ai" |
| Database | Supabase "Commercial Operations AI" (restored, ACTIVE_HEALTHY; tables still empty) |

The two services call each other: the site calls the AI service (`AI_SERVICE_URL`) and the AI service reads the catalog from the site (`NEXT_API_URL`). A Space URL is `https://<user>-<space>.hf.space` in lowercase. Never paste keys, tokens or the database password into chats or commits: type them only into the Space settings or `app/.env.local`.

## 1. Supabase tables (you run this once)
1. Supabase -> project -> **Connect** -> copy the **Transaction pooler** string (port 6543). Put the database password in it (letters and digits only is easiest; URL-encode special characters).
2. Put it in `app/.env.local` on its own line: `DATABASE_URL=postgresql://...` (git-ignored).
3. Run:
```powershell
Push-Location .\app
npm run db:check
npm run db:setup
npm run db:check
Pop-Location
```
Then tell Claude: it can list the tables and run the Security Advisor through its Supabase access (read-only).

## 2. Hugging Face account and token
huggingface.co -> sign up -> Settings -> Access Tokens -> create a token with **Write** access. In PowerShell: `$env:HF_TOKEN = "hf_..."` (stays in that terminal only).

## 3. AI service Space
```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\r6\deploy-hf.ps1 -Target ai -HfUser YOURNAME -DryRun
powershell -ExecutionPolicy Bypass -File .\scripts\r6\deploy-hf.ps1 -Target ai -HfUser YOURNAME
```
Then on huggingface.co -> Space "rezalee-ai" -> **Settings** -> **Variables and secrets** add as **Secrets**:
- `AI_SERVICE_TOKEN`: a long random string (generate: `node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"`); you will reuse it in step 4.
- `GEMINI_API_KEY`, and at least one backup key so the AI keeps answering when one free tier is rate limited: `GROQ_API_KEY` (console.groq.com), `CEREBRAS_API_KEY`, `MISTRAL_API_KEY` or `OPENROUTER_API_KEY`. Providers with a key are used in the order Gemini, Groq, Cerebras, Mistral, OpenRouter; one that fails rests for 45 seconds.

and as **Variables**: `NEXT_API_URL` = `https://YOURNAME-rezalee-store.hf.space`, `AI_SERVICE_CORS_ORIGINS` = the same URL, `GEMINI_MODEL` = `gemini-3.5-flash-lite`.
Wait for the build, then open `https://YOURNAME-rezalee-ai.hf.space/health`: it should show `"status":"ok"` and your providers.

## 4. Website Space
```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\r6\deploy-hf.ps1 -Target store -HfUser YOURNAME
```
Space "rezalee-store" -> Settings -> Variables and secrets:

| Name | Kind | Value |
|---|---|---|
| `DATABASE_URL` | Secret | the Supabase pooler string |
| `AI_SERVICE_TOKEN` | Secret | the same token as in step 3 |
| `OPERATOR_TOKEN` | Secret | another long random string (you type it into the seller panel's "Operator token" field) |
| `AI_SERVICE_URL` | Variable | `https://YOURNAME-rezalee-ai.hf.space` |
| `AI_SERVICE_TIMEOUT_MS` | Variable | `55000` (values above 60000 are ignored) |
| `DB_POOL_MAX` | Variable | `3` |

Do NOT put Gemini or other LLM keys on the website Space: its `/api/run` endpoint has no rate limit, and the chat only needs them on the AI service.
The first build downloads fonts and packages and can take several minutes.

## 5. Keep it awake and prove it works
GitHub repo -> Settings -> Secrets and variables -> Actions -> **Variables**: add `AI_SERVICE_URL` and `APP_URL` (see `.github/workflows/keep-warm.yml`). Then:
```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\r6\deploy-check.ps1 -AppUrl https://YOURNAME-rezalee-store.hf.space -AiUrl https://YOURNAME-rezalee-ai.hf.space
```
Expected: PASS for health, 160 products, the site-to-AI link and the chat questions; "LLM provider configured" must be PASS, not WARN. Paste the SUMMARY back to Claude.

## Demo-day fallback: your own PC plus a free tunnel
Needs no account at any host. Install `cloudflared` once (Cloudflare's quick tunnel needs no login).
```powershell
# terminal 1
Push-Location .\ai-service; uvicorn app.main:app --port 8000; Pop-Location
# terminal 2 (AI_SERVICE_URL tells the site where the AI service is)
Push-Location .\app; $env:AI_SERVICE_URL = "http://localhost:8000"; npm run dev; Pop-Location
# terminal 3: prints a public https://...trycloudflare.com address for the site
cloudflared tunnel --url http://localhost:3000
```
`npm run dev` avoids the production build, which needs to download Google Fonts. The address changes every run and works only while your PC and the three terminals are on.

## Known limits (honest list)
- The Hugging Face path is untested end to end. The script's dry run, the AI service start command and the site-to-AI link were tested locally; the Space build, the Space API calls and the Supabase connection were not.
- Free Spaces sleep after about 48 hours without traffic and wake on the next visit (can take minutes); the keep-warm workflow reduces this. Spaces are public: anyone with the URL can use the site, and the seller token is one shared secret, not a real login.
- Chat memory per session lives in the AI service's RAM; a restart clears it.
- Without any provider key the AI service answers only simple product searches with its own NLU; follow-up and comparison questions return 503.
- Free-tier model names change; if a provider keeps failing, check `GROQ_MODEL`, `CEREBRAS_MODEL` or `MISTRAL_MODEL` in its console. Failover was tested only with simulated providers.
- The site limits each visitor to 12 chat questions a minute to protect the free tiers.
- Free-tier terms change; check the dashboards before the presentation.
