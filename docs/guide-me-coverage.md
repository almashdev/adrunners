# Guide me coverage

Guide me (kit `guide-me`, migration `0042_guide_me.sql`) is in the staff header for every role and on the advertiser's account page. Step files are `src/features/guide-me/flows/*.json`; `tests/unit/guide-me-flows.test.ts` checks each one with the kit's `checkFlows` (every `data-guide` name it points at is on a live screen). Runs are kept per person (`app.guide_me_run`); an Admin reads completions and drop-off with `app.guide_me_report`.

| Who | Workflow | Step file |
|---|---|---|
| Admin, Sales | Quote a slot request | `ar-quote-slot.json` |
| Admin, Operations | Move a booking along | `ar-move-booking.json` |
| Every staff role | Report a problem with a page | `ar-report-problem.json` |
| Advertiser | Find your quote and pay | `ar-advertiser-quote.json` |

Not covered yet: Operations' runs and distribution pages and Finance's money pages; they need their `data-guide` anchors next.
