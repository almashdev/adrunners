# AdRunners master spec

What AdRunners is, what it sells, pricing and fees, roles and portals, workflows, integrations and accounts, the owner's rules, what is done, what is open and known bugs. Written Dec 4, 2026 for the move to the Claude Code project (one project for all businesses, one repo each).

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

## 8. What is done

R1, R2 parts 1 and 2, the R48 port and R48b are built and checked locally (docs/knowledge-base.md release log). The rebuilt app became main on Nov 28 with the Nov 28 CarmaCars hotfixes ported. Not deployed on the Almash server yet.

Done REQs: none fully done with a test yet.

## 9. What is open, in order

1. Go live on the server with every setup item working (the "Live" REQ above); owner clicks taken to the last step.
2. Port the CarmaCars releases and hotfixes since Nov 28 by copying the code.
3. SEO pages rebuilt against the CarmaCars template, with the exact page count first.
4. The app on the App Store and Google Play.
5. Shared staff tools, growth and investor items.
6. Open questions and their defaults: `docs/handoff/OPEN_QUESTIONS.md`.

## 10. Known bugs and gaps

- The phone number in the old site differed by one digit from the shared line (OPEN_QUESTIONS 7).
- The design kit guard waits for the CarmaCars branch it comes from (Nov 28 port checklist).
- Nothing is deployed on the Almash server yet, so no live check has been run.
