# Deploying Rezalee live (all free)

Three pieces, each on its own free host:

| Piece | Host | Why |
|---|---|---|
| Website + API (`app/`, Next.js) | Vercel | Built for Next.js. Hobby functions run up to 300 s. |
| AI service (`ai-service/`, FastAPI) | Render (free web service, Docker) | Runs Python, scikit-learn and LangGraph; 512 MB RAM. |
| Database | Supabase (free Postgres) | The app already supports `DATABASE_URL`. |

The two services call each other: the site calls the AI service (`AI_SERVICE_URL`) and the AI service reads the catalog from the site (`NEXT_API_URL`). So you deploy in this order and come back once to fill in the second URL.

Status of this guide: the Docker start command, the site-to-AI link and the chat route were run locally (see `scripts/r6/deploy-check.ps1`). The Render, Vercel and Supabase steps below have NOT been run by Claude, because they need your accounts. The first real deploy may need small fixes; paste the error text and Claude will fix it.

Never paste real keys or the database password into chats or commits. Type them only into the Render, Vercel or `.env.local` fields below.

## 1. Supabase (database)
1. Open the Supabase dashboard. The project "Commercial Operations AI" was **paused (INACTIVE)** when Claude checked on 2026-12-20. Click **Restore project** and wait until it shows Healthy.
2. Project -> **Connect** -> copy the **Transaction pooler** connection string (port 6543). Replace `[YOUR-PASSWORD]` with the database password. If the password has characters like `@ # / ?`, URL-encode them or reset the password to letters and digits only.
3. Put it into `app/.env.local` on its own line: `DATABASE_URL=postgresql://...` (this file is git-ignored).
4. Create the tables and the demo data once:
```powershell
Push-Location .\app
npm run db:check
npm run db:setup
npm run db:check
Pop-Location
```
The last check should show the catalog products. Then open Supabase -> Advisors -> Security and read any warnings.

## 2. Render (AI service)
1. render.com -> sign in with GitHub -> **New +** -> **Blueprint** -> choose the repo and the branch that contains `render.yaml` -> **Apply**.
2. When asked, or later under the service's **Environment** tab, fill in:
   - `GEMINI_API_KEY` (your Google AI Studio key). Add at least one more key as a backup, so the AI keeps answering when one free tier is rate limited: `GROQ_API_KEY` (console.groq.com), `CEREBRAS_API_KEY`, `MISTRAL_API_KEY` or `OPENROUTER_API_KEY`. Every provider with a key is used, in the order of `LLM_PROVIDERS`; one that fails rests for 45 seconds and the next takes over.
   - `NEXT_API_URL`: type `https://example.com` for now, you will correct it in step 4.
   - `AI_SERVICE_CORS_ORIGINS`: also `https://example.com` for now.
3. `AI_SERVICE_TOKEN` is generated for you. Open the Environment tab and copy it (you need it in step 3).
4. Wait for the first deploy. Open `https://<service>.onrender.com/health`: you should see `"status":"ok"` and the providers list including `gemini`.

## 3. Vercel (website)
1. vercel.com -> **Add New** -> **Project** -> import the same repo.
2. **Root Directory: `app`**. Framework: Next.js (auto).
3. Environment variables (Production):

| Name | Value |
|---|---|
| `DATABASE_URL` | the Supabase pooler string from step 1 |
| `DB_POOL_MAX` | `3` |
| `AI_SERVICE_URL` | `https://<service>.onrender.com` (no trailing slash) |
| `AI_SERVICE_TOKEN` | the same token you copied from Render |
| `AI_SERVICE_TIMEOUT_MS` | `55000` (the app ignores values above 60000) |
| `OPERATOR_TOKEN` | a long random secret (generate below) |

Generate a secret: `node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"`. Without `OPERATOR_TOKEN` the seller endpoints answer 503 in production on purpose.
4. Deploy. If the **Production Branch** is not the branch you want live: Project -> Settings -> Git -> Production Branch.

## 4. Close the loop
Back in Render -> Environment: set `NEXT_API_URL` = your Vercel URL (no trailing slash) and `AI_SERVICE_CORS_ORIGINS` = the same URL. Save (it redeploys).

## 5. Keep everything awake
GitHub repo -> Settings -> Secrets and variables -> Actions -> **Variables** -> add `AI_SERVICE_URL` (Render URL) and `APP_URL` (Vercel URL). The workflow `keep-warm` then pings both every 10 minutes (the site ping also touches the database so the free Supabase project does not pause). If the workflow does not start, open Actions and enable workflows.

## 6. Prove it works
```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\r6\deploy-check.ps1 -AppUrl https://YOUR.vercel.app -AiUrl https://YOUR.onrender.com
```
Expected: PASS for health, 160 products, the site-to-AI link and the chat questions; the "LLM provider configured" line must be PASS (not WARN). Paste the SUMMARY back to Claude. The first call after idle can take about a minute (free Render wakes up slowly).

Seller side: open the seller workspace, paste your `OPERATOR_TOKEN` into the "Operator token" field (AI Hub or Approvals), then Connect.

## Known limits (honest list)
- Render free: 0.1 CPU and 512 MB; the first request after a sleep is slow. The keep-warm workflow reduces this but GitHub may delay scheduled runs.
- Chat memory per session lives in the AI service's RAM. A redeploy or crash clears it (the site still sends the conversation context with each question).
- Without any provider key the AI service answers only simple product searches with its own NLU; follow-up and comparison questions return 503. That is why the key matters.
- Free tiers have rate limits and their model names change; with several keys configured the service switches provider by itself, but check `GROQ_MODEL`, `CEREBRAS_MODEL` and `MISTRAL_MODEL` in each console if a provider keeps failing. Failover was tested only with simulated providers, never against the real APIs.
- The site limits each visitor to 12 questions per minute, to protect the free tiers.
- The seller token is one shared secret, not a real login. Fine for a course demo, not for real customers.
- Free-tier terms change; check the dashboards before the presentation.
