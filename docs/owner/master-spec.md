# AdRunners master spec

What AdRunners is, what it sells, pricing and fees, roles and portals, workflows, integrations and accounts, the owner's rules, what is done, what is open and known bugs. Written Dec 4, 2026 (sections 8 to 10 updated Dec 23) for the move to the Claude Code project (one project for all businesses, one repo each).

How to use it: this file summarises. The rules with the owner's words, dates and Done when lines are in `docs/owner/requirements.md` (REQ ids below). Build detail: `CLAUDE.md`, `docs/handoff/` (BUILD_PLAN, OPEN_QUESTIONS, SEO_PAGES, GO_LIVE, OWNER_STEPS), the knowledge base and `docs/releases/`. Rules for every Almash business: almashdev/almash `docs/owner/requirements.md` and its master spec. Never write account, card or ID numbers, keys or personal details here.

## 1. What it is

Sells flyer and door-hanger ad slots to local advertisers in the Greater Toronto Area, with print, distribution or both as a bundle. Main selling point: one advertiser per industry on each shared run in an area. Domain: adrunners.ca.

## 2. Offerings

- Door-hanger ad slots on shared runs, one advertiser per industry per run
- Flyer slots
- Printing, distribution, or both as a bundle
- Campaigns and bundles, extra runs, late booking, promo codes

## 3. Pricing and fees

Every price and fee is a setting an Admin can change, never a constant in code. Values marked OPEN_QUESTIONS are working defaults the owner has not confirmed.

- Rate card per slot type and area, with area multipliers, all settings in Admin (OPEN_QUESTIONS 2, 3, 8)
- Bundle discounts (owner model: competitor-benchmarked pricing)
- Quotes paid online; refunds need Admin approval; cancellations by tier

## 4. Roles and portals

| Role | Does |
|---|---|
| Admin | Everything, Settings |
| Sales | Slot requests, leads, To dos, runs, visitors |
| Operations | Runs and run capacity |
| Finance | Money, read and close |
| Distributor | Delivers runs with photo proof |
| Advertiser | Requests slots, pays quotes, approves proofs |

Staff sign in through the Almash hub (single sign-on). Every Admin upgrade also goes to each relevant staff portal. Hiring pages feed the central Almash careers page.

## 5. Workflows

- Slot request > quote > paid > artwork and proof approved > printed > run delivered with photo and location proof > report
- One run per area per month by default; capacity per run and slot type is a setting

## 6. Integrations and accounts

| Service | Use |
|---|---|
| Almash OVH server | App container behind Caddy, Postgres from migrations, storage, scheduler |
| Cloudflare | DNS, proxy, WAF, Turnstile |
| GitHub | Source of truth for code and database; CI |
| Amazon SES | All transactional and staff email; Resend for marketing only |
| Phone | the shared Almash Quo line through the hub |
| Payments | Processor still to be chosen; Stripe and Helcim are out |
| Google | Workspace mailbox and aliases, Search Console |
| Server AI | Live chat and auto-replies; Gemini only for image generation |
| App stores | Almash Corp Apple and Google developer accounts |
| Almash hub | Single sign-on, shared phone line, lead inbox, internal API `/internal/v1` |

## 7. The owner's rules (summary; full wording in the REQs)

- REQ-001 Port the CarmaCars Nov 28 hotfixes (done on the rebuilt app; design kit guard open)
- REQ-002 One infrastructure like CarmaCars; OpenClaw removed (in progress)
- REQ-003 Every CarmaCars upgrade and fix is ported here by copying the code (in progress)
- REQ-004 SEO pages built from the CarmaCars SEO spec as the template (not started)
- REQ-005 An app launched on the App Store and Google Play, ranking high (not started)
- REQ-006 Live, with every part of the setup working (in progress)
- REQ-007 Own branding everywhere; the owner's name never public (in progress)
- REQ-008 Shared staff tools from CarmaCars: central inbox, hottest leads first, PDF signing, tips, call helper (not started)
- REQ-009 Growth: Growth operator role, backlinks, ChatGPT profile, social content calendar, holiday promos (not started)
- REQ-010 Investor portal and self-healing site (not started)
- REQ-011 The shared Almash phone line (in progress)
- REQ-012 Card processor: Stripe and Helcim are out (not started)
- REQ-013 The master spec and this file hold everything; nothing lives only in chat (in progress)

Also from the shared working rules (CLAUDE.md): output is final; answer, next steps, validation, edge cases; one combined CI run per release; fixes to a live site ship as hotfixes; push finished work without asking; plain short English, no em dashes; never guess a value.

## 8. What is done (Dec 23, 2026)

Built and passing the full checks. Not live: the business needs a working domain (adrunners.ca lapsed and belongs to someone else).

- Website, portals and phone app on one code base; database migrations up to 0079.
- Search pages on the shared visual board with real local data, sitemaps and share images.
- Lead dashboard, live chat in plain code, grouped alerts, spend guard on AI calls, growth tools (offers, first-call wins, email look).
- Phone app for iPhone and Android in apps/adrunners-native; the store accounts and submission are owner steps.

Status of each instruction, with proof: `docs/owner/requirements.md`.

## 9. What is open

1. Domain: getadrunners.ca or the old one recovered, the owner decides.
2. The app on the App Store and Google Play (owner accounts).
3. Open questions and their defaults: `docs/handoff/OPEN_QUESTIONS.md`.

## 10. Known bugs and gaps

- None known beyond section 9. New ones go to `docs/owner/requirements.md` the same day.
