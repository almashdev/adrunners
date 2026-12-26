# 0159 An address that email does not reach (REQ-135)

An address that bounced, or that marked us as spam, gets nothing more. Until now a quote, a proof or a receipt to it just did not go, and nobody was told.

- Sales gets a To do for an advertiser and Operations for a distributor, when the bounce comes in and when a later email cannot go. One is open at a time.
- Details to fix lists it on their page and in the list, on the website and in the app.
- The email reminder of Details to fix is refused for such an address, with the reason.
- A new address closes the To do.

Test: `db/tests/99_zz_dead_address.sql`.
