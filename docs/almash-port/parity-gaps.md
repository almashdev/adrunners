# Parity gaps vs CarmaCars (REQ-068), AdRunners

Owner, Dec 5: "Make sure every Almash build is just as nice if not nicer than the CarmaCars build ..." and "There's a lot of gaps, not just that. Fill them".
Rows are checked by opening the page or the code. Status: done, exists, waits for kit, open (with the plan), not applicable.

| Area | CarmaCars | AdRunners (checked Dec 5) | Fix | Status |
|---|---|---|---|---|
| Unanswered desk | /staff/unanswered | none | `/staff/unanswered` (0047): leads, texts, missed calls, late marked | done |
| Reviews desk and review page | /review, /admin/reviews | only an external review link in the delivered email | `/review/<token>`, `/staff/reviews`, alert for low ratings, email button (0048) | done |
| Tasks | /admin/tasks | `/staff/todos` | none | exists |
| Messages | /admin/messages | `/staff/phone` (texts and calls) | none | exists |
| Logs, audit, bug reports | audit, bug-reports | `/staff/logs` (activity, bugs, errors, emails) | none | exists |
| Account details | profile | "Your details", saved card, documents, updates, discounts on `/account` | none | exists |
| Account notifications | notifications | `/account/notifications` | none | exists |
| Visitors | live | `/staff/visitors` | live map waits for kit | waits for kit |
| Gift cards | gift cards | none | not applicable yet: ad slots are booked against a run date, no stored value sold | not applicable |
| On-site search | search | none | kit search wired: `/api/search/index`, button in the header, `/` and Ctrl+K (0.4.2). Axe on the open dialog is clean (kit 556ae1b), checked in `tests/e2e/search.spec.ts` | done |
| Live chat AI with hand-back | chat | 0052, `/api/chat`, `/staff/chat`, widget on every public page, waiting chats in Unanswered (0053) | kit chat 0.4.2 on the server model (LLM_URL); price answers point to the calculator | done |
| Visitor map and pulse, sounds, what's new | kit modules | none | wire when the parity-kit tags land | waits for kit |
| App shell and push | Capacitor app | Expo native app (`apps/adrunners-native`), mobile API and sessions (0033) | phone alerts (0054, test alert, topic choices honoured), app link files (404 until the Apple and Android keys are set), EAS workflow, publish steps and listing in `docs/apps` | built; waits for the owner store and Firebase accounts |
| Money, payouts, reconciliation desks | /admin/money, payouts, reconciliation | `/staff/accounting` ledger only | `/staff/distributors` (0056): drops with proof, confirmed by a second person, payouts prepared as an Admin To-do, statement page `/my-statement/<token>`. `/staff/reconciliation` (0057): pasted bank lines matched to payments, refunds and payouts, plus owing, overpaid and books exceptions | done |
| Referral partners | referral desk | none | 0055: `/partners` page and signup, `/r/<code>` links, code on the request form, QR flyer PDF, `/staff/referral-partners` desk, fees earned on delivered and paid slots, taken back on refund, payouts prepared as an Admin To-do, partner page `/my-partner/<token>` | done |
| Incidents | incidents | none | `/staff/incidents` (0049): record, alert, settle with a note | done |
| Check-ins | handover | `/staff/evidence` (proof of delivery) | none | exists |
