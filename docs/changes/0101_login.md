# 0101: Phone alerts end with the private link; three unused staff emails removed

Shipped with the Almash login for advertisers (REQ-114), which needs no database change of its own.

- A distributor's phone remembers which private link it was set up with (its hash, never the link). A new private link from Admin, ending the distributor, or a route link that ran out stops the alerts on the phones of the closed link and drops what waited for them. A phone that is also an advertiser's keeps that person's alerts.
- The payout email carries a key of its own, as route emails do. It used to replace the distributor's link, so every payout closed the page saved on the phone.
- `staff_site_alert`, `staff_site_recovered` and `staff_job_failed` are gone with their registry rows, their choice under Emails to you and the empty staff topic "Access and site health". Nothing sent them: self-healing (0045) raises an alert to every Admin, a top To do and a bug report at that moment.

Tests: `db/tests/99_login.sql`. Rollback: the previous image works on this schema; phones set up before this release stop at the next new link.

**Sign-up asks for no password.** The emailed link proves the mailbox, then the person chooses the password. Before, whoever signed up first with somebody else's address could set its password. The first sign-in with a Continue with Google or Almash login works as before.
