# AdRunners

Door hanger and flyer printing and door to door distribution in the Greater Toronto Area. Advertisers pick an area and a run, ask for a slot, and AdRunners prints and delivers. One business per industry on each run.

- Start here: `CLAUDE.md` (rules), `docs/knowledge-base.md` (what exists and where), `docs/releases/` (what shipped).
- Run it locally: a Postgres you run, then
  ```
  PGADMIN=postgres://postgres@127.0.0.1:5432/postgres scripts/local-db.sh     # prints DATABASE_URL
  cp .env.example .env.local   # fill DATABASE_URL and SESSION_SECRET
  npm ci && npm run dev        # http://localhost:3104
  ```
- All checks, the same steps as CI: `PGADMIN=<superuser url> npm run check`.
- Hosting: the Almash server (`infra/README.md`). No Vercel, no Cloudflare Workers.
