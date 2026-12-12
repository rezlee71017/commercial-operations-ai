# Rezalee R2-B2C — Verification preparation and documentation alignment

## Scope

This small follow-up prepares a repeatable, non-browser verification pass after R2-B2A and R2-B2B have been applied. It does not open the website, start either server, mutate the local database, install packages, run live providers, or commit changes.

## Changes

| Item | Status | Notes |
|---|---|---|
| Explicit app TypeScript script | IMPLEMENTED-UNTESTED | Adds `npm run typecheck` using the repository-local TypeScript compiler. |
| Root TypeScript shortcut | IMPLEMENTED-UNTESTED | Adds `npm run typecheck` at the repository root, forwarding to `app`. |
| Windows verification runner | IMPLEMENTED-UNTESTED | `scripts/verify-r2.ps1` runs `git diff --check`, ESLint, TypeScript, Vitest, Next build, pytest and compileall in sequence. It continues after individual failures and prints a summary. |
| Verification logs | IMPLEMENTED-UNTESTED | Detailed command output and a summary are written to a timestamped folder under `$env:TEMP`; no logs are added to the repository. |
| Secret-safe environment inspection | IMPLEMENTED-UNTESTED | The script reports whether key variables are set and whether the web/service shared token matches. It never prints token or provider-key values. |
| AI service README alignment | IMPLEMENTED | Removes stale text claiming customer bundle discounts are unavailable and documents that customer quote/checkout are Next.js endpoints. |
| AI Hub order-line aggregation | IMPLEMENTED-UNTESTED | Indexes order items by order ID once and reuses the index for bundle co-occurrence, avoiding repeated full scans of the latest 5,000-order window. |

## How to run

From the repository root in PowerShell:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy RemoteSigned
.\.venv\Scripts\Activate.ps1
.\scripts\verify-r2.ps1
```

If the production build is intentionally deferred, use:

```powershell
.\scripts\verify-r2.ps1 -SkipBuild
```

The script assumes `node`, `npm.cmd`, `python`, and `git` are available on PATH and that the app and Python dependencies have already been installed. It does not run `npm ci` or `pip install`.

## Intentionally deferred until the site is opened

- Browser walkthrough and responsive visual inspection.
- Full browser E2E: customer chat → bundle quote → cart → demo checkout → seller Orders.
- AI service HTTP smoke and 12-scenario eval runner (the Next.js catalog API must be running).
- Live Gemini/OpenRouter provider smoke (requires configured provider keys and may consume quota).
- Manual verification of seller token entry, approval/rejection, proposal editing and rule what-if interactions.

## Verification status

- Python `compileall` was rerun against the delivered source tree: PASS.
- The full local verification runner itself has not been executed on the user's Windows checkout. Its commands remain `IMPLEMENTED-UNTESTED` until the user runs it and shares the summary/logs.
- No production readiness or live-provider functionality is claimed by this patch.
