# Guide me coverage

Guide me (kit `guide-me`, migration `0042_guide_me.sql`) is in the staff header for every role and on the advertiser's account page. Step files are `src/features/guide-me/flows/*.json`; `tests/unit/guide-me-flows.test.ts` checks each one with the kit's `checkFlows` (every `data-guide` name it points at is on a live screen). Runs are kept per person (`app.guide_me_run`); an Admin reads completions and drop-off with `app.guide_me_report`.

| Who | Workflow | Step file |
|---|---|---|
| Admin, Sales | Claim a lead | `ar-claim-lead.json` |
| Admin, Sales | Quote a slot request | `ar-quote-slot.json` |
| Admin, Operations | Move a booking along | `ar-move-booking.json` |
| Admin, Operations | Plan a run | `ar-plan-run.json` |
| Admin, Operations | Order the prints of a run | `ar-print-order.json` |
| Admin, Operations | Give a route to a distributor | `ar-assign-route.json` |
| Admin, Operations | Check a route and its photos | `ar-check-photos.json` |
| Admin, Finance | Record a payment | `ar-record-payment.json` |
| Admin, Finance | Match an e-Transfer | `ar-match-bank.json` |
| Admin, Finance | Prepare a payout | `ar-prepare-payout.json` |
| Admin | Change a setting | `ar-change-setting.json` |
| Every staff role | Report a problem with a page | `ar-report-problem.json` |
| Advertiser | Find your quote and pay | `ar-advertiser-quote.json` |
| Advertiser | Check your proof | `ar-advertiser-proof.json` |

The distributor's page has no Guide me on purpose: it opens by a private link without a sign-in, so there is no person to keep a run for. It shows one route at a time with the next button only, and a new distributor gets the steps card (kit `steps`) with the one thing to do now.
