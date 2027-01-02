# 0092: The waitlist

When a run is full, or an industry is taken on it, the request form, the area pages and the app say so before anything is sent, offer the next open run and free areas nearby, and offer a place in line (`app.waitlist`, one line per run and industry).

**A place that opens.** Each minute `app.waitlist_tick` offers an open place to the first in line. One email carries a private link that holds the place for `waitlist_hold_hours`. Not used in time: the next in line gets it. A sent request keeps the place for `waitlist_quote_hours` while staff quote it, and while the quote can be paid.

**One rule.** A held place counts as taken in `app.run_check`, so the form, staff and the app all refuse to sell it twice. The row is locked while it is offered or claimed. Only the hash of a link is stored. A failed email is sent again with a new link; a sent one is not repeated.

Settings: `waitlist_on`, `waitlist_hold_hours`, `waitlist_quote_hours`. Tests: `db/tests/90_waitlist.sql` (order, hold, expiry, claim), `tests/e2e/results.spec.ts`. Rollback: the previous image cannot use a hold link and shows a held place as taken until it runs out.
