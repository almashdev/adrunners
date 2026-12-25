# AdRunners infrastructure

Owner rule, November 13, 2026: no Vercel and no Cloudflare Workers. AdRunners runs on the Almash server.

| Piece | Where |
|---|---|
| Website and portals | One Next.js standalone Node server (`output: 'standalone'`) in the `adrunners` container, behind Caddy. Image from `infra/Dockerfile` (a copy of the platform's `infra/docker/app.Dockerfile`). |
| Compose, Caddy site, deploy, rollback | The platform repository's `infra/` (`almash deploy adrunners`, `almash migrate adrunners`, `almash rollback adrunners`). This repository holds no copy, so there is one place to fix them. The one exception is the Caddy site file, `infra/site.caddy`, because it names the sign-in routes the public can reach (REQ-112). |
| Database | Postgres on the same server: database `adrunners`, role prefix `adr_`. Migrations in `db/migrations`, applied in number order. The web role is a member of `service_role` and may only call the functions pinned in `db/tests/02_security.sql`. |
| Scheduled work | `infra/systemd/adrunners-tick.timer` calls `POST /api/tick` every minute with `TICK_SECRET`. No vercel.json, no Worker cron. |
| Email | Routed by category (kit 0.1.2): Amazon SES for every email. Bounces and complaints arrive at `/api/webhooks/ses` (SNS, signature checked). |
| Files | Artwork lives in a folder on the server, mounted into the container as `STORAGE_DIR` (`/srv/almash/data/storage/adrunners` on the host). Files are served only through `/api/artwork/<id>` after a permission check. Include the folder in the storage backup. |
| Advertiser sign-in | The business's own auth service (GoTrue of the slim Supabase set) on the private network: `AUTH_URL`, `AUTH_SERVICE_KEY`. It sends no email itself; AdRunners' own templates carry the links. |
| Phone | Through the hub's gateway (`/internal/v1/comms/line`, `/comms/text`, and the hub posts `/internal/v1/comms/events` here). No phone key on this server. |
| Run a job by hand | `curl -X POST -H "x-tick-secret: $TICK_SECRET" "http://127.0.0.1:3104/api/tick?job=<name>"` (names in `src/server/tick.ts`). |
| Cloudflare | DNS and proxy only. Turnstile on public forms. |
| Internal API | `/internal/v1/*` is signed by the hub. Set `INTERNAL_API_HOSTS` to the private hostname the hub calls, so the public hostname answers 404 there. |

Environment names are in `.env.example`. Real values live in `/etc/almash/adrunners/web.env` on the server.

Local checks, the same steps as CI: `PGADMIN=<superuser url> npm run check`.
