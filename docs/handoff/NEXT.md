# AdRunners: what is next

Written 2026-11-20 at the end of the R48 port session. Fresh session per release, seeded from `docs/knowledge-base.md`.

## Pending, in this order

1. **Opus security audit (still pending).** Audit the whole build, the site, the portals, the database and the native app, against all 20 items of `docs/almash-port/security-checklist-reel.md`. Fix each with a test or write down why it does not apply. Use Opus; Fable is never used. Nothing goes live before this is done. A first pass is in `GO_LIVE.md`, "Security audit".
2. **The CI run on the draft pull request** (`almash-rebuild` to `main`): fix anything it finds in one combined change, then repeat once.
3. **The rest of R2, what is left:** web push (needs the push keys and the `web-push` package; the table, the choices and the "alerts stopped" notice come with it). Done in R48b: view as an advertiser, account merge, data exports, PDF invoices and receipts. Native app screens for each are in the app except view as and merge (staff only).
4. **R48b is built** (`docs/releases/r48b.md`): notification choices, the terms pop-up, data checks, fee evidence and the dispute kit, the content calendar, the birthday credit, lead sources and merge. Still open from the R48b list:
   - Push re-subscribe and an "alerts stopped" notice once the Firebase key exists.
   - Rewards beyond the birthday credit (points, tiers, merch kits): the owner has not confirmed advertiser rewards beyond the $25 credit. It is on by default (`rewards_on` in Settings).
   - Staff perks: not built. They are for in-person staff only and none exist until R3.
   - Evidence for a distributor's delivery photos joins the dispute kit when R3 brings them.
5. **Release R3 (distributors and runs)** is NOT built, so **tips are not built**: no AdRunners staff member delivers in person until R3. R3 brings the distributor portal, tips (10, 15, 20 percent and custom, split 50/50 between the salesperson and the distributor, ported from Ajar migration 0070), staff rewards for in-person staff only, the missing check-in and check-out photo list, and distributor payouts into the ledger account 2000. Port the same screens into the app.
6. **Release R4 to R7** as in `BUILD_PLAN.md`.

## Standing rules

- Every Admin upgrade also goes to the staff roles it concerns. Finance now has Accounting; Sales and Operations have the same pages as before.
- Any change to a screen a guide describes changes the guide in the same release (`npm run learn:check` is in CI).
- Queue new requests into the next release; one combined CI run per release.
