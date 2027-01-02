# Two days between emails with offers (platform REQ-150, 0226)

- A holiday greeting or the email of a sale or event leaves out a person who got another email with an offer or news in the two days before (`app.offer_mail_recent`). It is about its day, so it does not wait: they get the next one.
- Emails a person asked for (new run dates, the reminder of their own code) still go, and they count.

Test: `db/tests/99_zz_greetings.sql`, the site round test.

Migration: 0226_offer_gap
