## adrunners

Patches 0001 and 0002 are applied to the live site; what each changed is in `APPLIED.md` next to this file (the patch files are archived outside the repository).

- **0001** `/api/contact` and `/api/send-estimate` deleted (no page called them; the forms post to the Almash relay). Blog HTML passes through `lib/sanitize-html.ts`, a dependency-free allow-list sanitizer (tested with 32 attack strings and 20,000 random inputs: no script, handler, style or unsafe link survives; output is stable when sanitized twice). Slug URL-encoded.
- **0002** standalone build, Dockerfile, health routes, `@vercel/*` and the unused `resend` package removed.
- Type errors: 1 / 5 (old: `components/Areas.tsx`). Build: pass. Probes: `/`, `/blog` 200; both old routes 404.
- Env: none (`RESEND_API_KEY`, `CONTACT_EMAIL` no longer read). Server needs: no cron, no storage.

