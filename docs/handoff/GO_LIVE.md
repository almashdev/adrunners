# AdRunners go-live

> **REQ-064 (Dec 5 2026): cards run on one joint Airwallex account; nothing runs on Stripe.** Skip every Stripe step below. Instead (the owner does these, nothing is typed for him): in Airwallex make an API client id and key scoped to Payment Acceptance with the server IP allowed, add a webhook to `https://adrunners.ca/api/webhooks/airwallex` for the payment_intent events and copy its secret; put `PAYMENTS_PROVIDER=airwallex`, `AIRWALLEX_CLIENT_ID`, `AIRWALLEX_API_KEY`, `AIRWALLEX_WEBHOOK_SECRET` in the server env file (`AIRWALLEX_ENV=demo` for the sandbox), redeploy, then add the Apple Pay domain file Airwallex gives. Until then cards are off and every pay page shows the Interac e-Transfer steps. Payouts are sent by e-Transfer from Admin To dos (no payout accounts). Helcim stays selectable (`PAYMENTS_PROVIDER=helcim`) until Airwallex is live. Full steps: almash docs/almash-port/airwallex.md.


What it takes to put adrunners.ca live on the Almash server, in order. Only the clicks a person must make are listed as owner steps (`OWNER_STEPS.md`); everything else Claude does by API once the sign-in exists. Checked 2026-11-20 against branch `almash-rebuild` (schema 0034). Nothing has been deployed and no DNS record was changed.

State today: releases R1, R1.1 to R1.3, R2 (parts 1 and 2) and the R48 port are built (`docs/releases`). The R48 port adds the in-house ledger, the native app and its API, run-time public keys, the design kit and its check, skeleton screens and the sign-in hardening. The production build, the full test suite and the smoke test run in GitHub CI on the draft pull request `almash-rebuild` to `main` (the only place they are run, by the machine rules); the result is on the pull request and is copied into "What passed" below when it is green. No production key exists yet and the server env file has not been written, so every value below is missing today.

## Owner clicks, in order

| # | Area | Exactly what to click | Browser or laptop on | Unblocks |
|---|---|---|---|---|
| 1 | Domain and DNS | Sign in to Cloudflare when Claude asks. If `adrunners.ca` is not a Cloudflare zone yet: at the registrar replace the two nameservers with the two Cloudflare shows (2 minutes). Claude then makes every record by API: `@` and `www` (proxied) to the Almash server, the email records (SES DKIM, SPF, DMARC), the BIMI record, the Search Console record, SSL Full (strict) and the bot-check widget | Yes | Everything below |
| 2 | Hub and hosting | Open the Almash hub, approve your own AdRunners Admin membership, set the break-glass password and its authenticator code. In GitHub (repo settings, Environments, `production`) confirm `DEPLOY_HOST`; Claude adds `PUBLIC_HOST` and `DEPLOY_SSH_KEY` | Yes | Staff sign-in, deploys |
| 3 | Payment account | Sign in to the AdRunners Stripe account. Developers, API keys, **Create restricted key** (write: Payment Intents, Refunds, Customers, Setup Intents, Checkout Sessions), paste it once; copy the publishable key the same way. Claude makes the webhook endpoint by API | Yes | Quotes paid online, refunds, the ledger's card lines |
| 4 | Email | Sign in to AWS when Claude asks (skip if the admin key was pasted before) and press Submit on the SES production access form (Canada Central). Paste the API key of the AdRunners Resend account | Yes | Every email |
| 5 | Google | Sign in to Google when Claude asks (Search Console, Google sign-in, Business Profile). After go-live: claim the AdRunners Business Profile and verify it | Yes | Search data, Google sign-in |
| 6 | After the first deploy | In Staff, Settings: approve the privacy policy and the terms once reviewed; confirm the money defaults (HST, the share of a slot price booked as printing, the refund after a proof is approved, payment limits); fill in area households with their source | No (any browser) | Honest copy, search pages, the books |
| 7 | Apps (separate track) | D-U-N-S for Almash Corp, Apple Developer Program and Google Play Console (organisation), the Firebase project, the final 1024 pixel app art | Yes | The store apps and phone alerts |

Then Claude, with no further click: writes `/opt/almash/env/adrunners.env` from the list below, creates the database `adrunners` and its roles and runs migrations 0001 to 0034, starts the slim Auth and Storage set, registers `adrunners` on the hub (role map, service keys, the shared line), installs the Caddy site and the minute timer from `infra/`, runs the CI `deploy` job from `main`, checks `/api/health` (schema 0034), points DNS at the server, submits the sitemap and posts the update.

Texts: urgent advertiser texts leave through the hub's shared line (647 575 3377 once the hub reports it). Every urgent notice also goes by email, so a text that fails, or that the hub holds past 24 hours, never leaves the advertiser without the news.

## Environment variables of the production build

Server env file `/opt/almash/env/adrunners.env` (names in `.env.example`). Status: **every value is missing today** because the file has not been written.

### Required (the site or its jobs fail without them)

| Variable | What it is | Waits for |
|---|---|---|
| `APP_ENV`, `APP_URL`, `APP_VERSION` | `production`, `https://adrunners.ca`, the commit | Nothing (the deploy sets the version) |
| `DATABASE_URL` | Role `adr_web` on the server's Postgres, database `adrunners` | Claude: database created on the server |
| `SESSION_SECRET`, `LINK_SECRET`, `VISITOR_SALT`, `TICK_SECRET` | Random values | Claude: generated on the server |
| `HUB_INTERNAL_URL`, `HUB_PUBLIC_URL`, `HUB_ISSUER` | The hub on the private network and its public address | Hub live on the server |
| `HUB_KEY_ID`, `HUB_KEY_SECRET`, `BIZ_KEY_ID`, `BIZ_KEY_SECRET`, `INTERNAL_API_HOSTS` | The keys between the hub and AdRunners, and the hostname the hub calls | Step 2 |
| `TURNSTILE_SECRET`, `TURNSTILE_SITE_KEY` | Bot check on the public forms. Until both are set, only a form sent from our own pages is accepted (src/server/person.ts), on top of the hidden field and the limits. The site key is public and read at run time | Step 1 |
| `AWS_SES_ACCESS_KEY_ID`, `AWS_SES_SECRET_ACCESS_KEY`, `AWS_SES_REGION` (`ca-central-1`), `AWS_SES_CONFIGURATION_SET`, `AWS_SES_SNS_TOPIC_ARN` | Advertiser, account and staff email, bounce handling | Step 4 |
| `AIRWALLEX_CLIENT_ID`, `AIRWALLEX_API_KEY`, `AIRWALLEX_WEBHOOK_SECRET` | Card payments and refunds. Cards stay off, and the pay page shows e-Transfer, until they are set | The note at the top |
| `FIELD_KEY_1` | 32 random bytes in base64: locks the bank details distributors give | Claude: generated on the server |
| `AUTH_URL`, `AUTH_SERVICE_KEY` | The advertiser sign-in service (slim GoTrue) on the private network | Claude: started on the server |
| `STORAGE_DIR` | The artwork folder on the server | Claude |

### Optional (each feature runs on its fake, or hides its button, until set)

| Variable | Feature | Waits for |
|---|---|---|
| `AUTH_GOOGLE` (`on`), `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google sign-in and Search Console | Step 5 |
| `BLOG_FEED_URL`, `CAREERS_FEED_URL` | Blog and careers (default the hub's feeds) | Nothing |
| `HUB_KEY_ID_NEXT`, `HUB_KEY_SECRET_NEXT` | Only during a key rotation | Nothing |

Never set in production: `EMAIL_PROVIDER=log`, `AUTH_PROVIDER=fake`, `HUB_COMMS=fake`, `SEARCH_PROVIDER=fake`, `STORAGE_PROVIDER=memory`.

### GitHub (repo `almashdev/adrunners`, environment `production`)

Variables `DEPLOY_HOST`, `PUBLIC_HOST`; secret `DEPLOY_SSH_KEY`. No app secret and no public key is a build input: the image is built once by the check job with none of them, and every value is read when the container starts.

## Nothing is baked into the build

Public keys (the bot-check site key and the card form's publishable key) are read when a request arrives: `src/lib/public-env.ts` on the server and `GET /api/public-config` for the browser. The CI check job builds with a marker value in every public name and fails when a marker is found anywhere under `.next/static` or `.next/server`. A unit test fails when any source file reads `process.env.NEXT_PUBLIC_` directly. What was wrong before and is fixed: the bot-check site key and the Stripe publishable key were read through build-time names, so an image built in CI without them would have refused every form and every card payment in production.

## What passed

- Local, on the build machine at the head commit: type check (site and app), lint of every changed file, unit tests (vitest, the ledger package tests, the app's API client tests), the database tests for the files this work touched (01_rls, 02_security, 04_fk_indexes, 22_ledger, 23_mobile), the text check, the design check, the guide and academy check, the migration guard.
- In CI on the draft pull request (not run locally by the machine rules): the production build, the full database suite with generated types compared, the ledger package suite, the smoke test with the SEO audit and the contract test, the browser tests at 375 and 1440 with axe, the dependency audit, the native app type check. **Go-live waits for this run to be green.**

## Security audit

The audit against `docs/almash-port/security-checklist-reel.md` is **done**: `docs/security/audit-2026-11.md` (0 high, 5 medium fixed, 8 low with 2 open). The first pass done during this build: items 2 (password and identifier length caps on every sign-in path), 6 (staff sign in through the hub's two-step sign-in; the code replay rules live in the hub), 8 (the app API uses opaque tokens, no JWT, only the hash stored), 11 (only Cloudflare's `CF-Connecting-IP`; a missing value shares one rate-limit bucket, never `X-Forwarded-For`), 12 (the `internal_api` views are locked down: no grant to `anon`, `authenticated` or `PUBLIC` and no schema access, enforced by `db/tests/01_rls.sql`; the audit decides whether to also make them `security_invoker`), 13 (no `Math.random` in `src`), 14 (constant-time compare on tokens), 16 and 17 (no deep merge of user JSON anywhere in `src`; the email test proves a script tag in a name is escaped), 20 (identities are folded with NFKC and lower case at sign-in, sign-up, links and resets, and look-alike letters cannot register).

## Not in this build (so nobody is surprised on day one)

- Per-type notification preferences for every user type, the "we've updated our terms" one-click pop-up, data-check pop-ups, evidence kits and dispute PDFs for fees, rewards, the social content calendar: see `NEXT.md`.
- Tips and staff rewards need distributors, which ship in release R3.
- Phone alerts from the app wait for the Firebase project (step 7); the app registers the phone and the site stores it, nothing is sent until the key exists.
- The app's per-type notification screens: until they ship, the site holds those choices.

## Round 4 (2026-11-25)

No new owner step for this build. The weekly staff meeting invites reach this build's staff from the hub once the hub sends email; in-site calls need the shared LiveKit (almash `docs/handoff/GO_LIVE.md`, round 4).
