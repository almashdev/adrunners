# Live-site security patches: applied

These patches were applied to the live site source (each one reverses cleanly there and no longer applies forward). The patch files themselves were taken out of this repository so the text check covers only what this repository writes; they quoted the old site's code verbatim, long dashes included. What each patch changed is kept below as plain notes. The original patch files are archived outside every repository on the build machine, in the hotfix archive folder for this business.

## 0001 Security: delete the dead email routes and sanitize remote blog HTML

Applied from the patch dated Fri, 13 Nov 2026 01:40:10 -0500.

- Removed /api/contact and /api/send-estimate. No page calls them (the
  forms post to the shared relay) and both put raw form text into HTML
  emails for anyone who posted to them. .env.example only described
  those routes and goes with them.
- Blog post bodies come from a remote API and were injected as raw HTML.
  They now pass through lib/sanitize-html.ts, a dependency-free
  allow-list sanitizer: output is rebuilt from escaped text and a fixed
  list of tags and attributes; scripts, styles, frames, forms, event
  handlers, inline styles and non-http(s)/mailto/tel/relative links are
  dropped; tags are balanced so a post cannot close page markup.
- The slug is URL-encoded before it goes into the API address.

No env var is needed (RESEND_API_KEY and CONTACT_EMAIL are now unused).

Files changed:

- `.env.example` (6 lines)
- `app/api/contact/route.ts` (60 lines)
- `app/api/send-estimate/route.ts` (113 lines)
- `app/blog/[slug]/page.tsx` (5 lines)
- `lib/sanitize-html.ts` (217 lines)
- 5 files changed, 220 insertions(+), 181 deletions(-)
- delete mode 100644 .env.example
- delete mode 100644 app/api/contact/route.ts
- delete mode 100644 app/api/send-estimate/route.ts
- create mode 100644 lib/sanitize-html.ts

## 0002 Hosting: build as a standalone Node server for the company server; remove Vercel pieces

Applied from the patch dated Fri, 13 Nov 2026 02:35:50 -0500.

The site leaves Vercel for a container on the company server (Next
standalone output behind the reverse proxy).

- next.config: output "standalone".
- infra/Dockerfile: copy of the shared app image (runs .next/standalone).
- /healthz (container health) and /api/health (deploy check: ok, biz,
  version; no secrets, no database call).
- Removed the @vercel/* packages and their components from the layout;
  lockfile refreshed.
- Removed the unused resend package (its routes were deleted).

Files changed:

- `app/api/health/route.ts` (15 lines)
- `app/healthz/route.ts` (6 lines)
- `app/layout.tsx` (4 lines)
- `infra/Dockerfile` (19 lines)
- `next.config.mjs` (3 lines)
- `package-lock.json` (370 lines)
- `package.json` (3 lines)
- 7 files changed, 107 insertions(+), 313 deletions(-)
- create mode 100644 app/api/health/route.ts
- create mode 100644 app/healthz/route.ts
- create mode 100644 infra/Dockerfile
