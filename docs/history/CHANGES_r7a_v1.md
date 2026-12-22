# r7a v1 (on top of branch feat/r6-gemini, d55ae30)

1. app/src/db/cli.ts - `npm run db:check` / `db:setup` now print the REAL error (code + hint) instead of only "Failed query". The password and address are never printed.
2. deploy/hf/store.Dockerfile - the site now listens on $PORT (Render sets it; falls back to 3000).
3. render.yaml - added the website as a second free Render service (embedded database, no Supabase needed).

Checked: tsc clean, eslint clean on cli.ts, vitest src/db 26/26 passed, cli tested with a bad address (prints cause + hint, no password).
NOT checked: full `next build` (my sandbox cannot reach Google Fonts), the Render deploy itself, Supabase with your real address.
