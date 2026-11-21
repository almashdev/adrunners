# AdRunners: what is next

Written 2026-11-20 at the end of the R48 port session. Fresh session per release, seeded from `docs/knowledge-base.md`.

## Pending, in this order

1. **Opus security audit (still pending).** Audit the whole build, the site, the portals, the database and the native app, against all 20 items of `docs/almash-port/security-checklist-reel.md`. Fix each with a test or write down why it does not apply. Use Opus; Fable is never used. Nothing goes live before this is done. A first pass is in `GO_LIVE.md`, "Security audit".
2. **The CI run on the draft pull request** (`almash-rebuild` to `main`): fix anything it finds in one combined change, then repeat once.
3. **The rest of R2** (unfinished release work from `docs/knowledge-base.md`): view as an advertiser, account merge, data exports, PDF invoices and receipts, web push. Native app screens for each as they land.
4. **Release R48b: the rest of the every-brand list that applies to AdRunners.**
   - Notification preferences for every user type (type by channel, quiet hours, instant, daily or weekly; locked: security, agreements, charges and fees, receipts, booking confirmations), on the site and in the app.
   - The one-click "We've updated our terms" pop-up for advertisers and staff, logged (the agreement versions and signatures exist since R2).
   - Data-check pop-ups (wrong-region address, missing name or phone, name mismatch), blocking and warning, fixable in place.
   - Evidence for every fee and a dispute kit PDF (the proof, the delivery photos, the signed terms and the payment, in one file) for chargebacks.
   - The monthly social content calendar with a staff approval queue (nothing posts unapproved).
   - Customer rewards with the $25 birthday credit and redeem-by-button, once the owner confirms advertiser rewards apply (the discount game exists).
   - Push re-subscribe and an "alerts stopped" notice once the Firebase key exists.
   - Duplicate-lead merge and lead source on every lead, if not already complete (check `app.lead`).
5. **Release R3 (distributors and runs)**, which brings the distributor portal, tips (10, 15, 20 percent and custom, split 50/50 between the salesperson and the distributor), staff rewards for in-person staff only, the missing check-in and check-out photo list, and distributor payouts into the ledger account 2000. Port the same screens into the app.
6. **Release R4 to R7** as in `BUILD_PLAN.md`.

## Standing rules

- Every Admin upgrade also goes to the staff roles it concerns. Finance now has Accounting; Sales and Operations have the same pages as before.
- Any change to a screen a guide describes changes the guide in the same release (`npm run learn:check` is in CI).
- Queue new requests into the next release; one combined CI run per release.
