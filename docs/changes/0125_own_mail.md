# 0125: no mail and no e-Transfer to the name we lost (almash REQ-008)

Migration `db/migrations/0125_own_mail.sql`. Test: `db/tests/99_own_mail.sql`.

The support, e-Transfer and staff alert addresses were still saved on the old name, which belongs to somebody else now. While they are, they read as empty everywhere but in Admin, Settings:

- The footer, the contact page, the app and the data for search engines show no email address. Sentences that said "write to" point to the contact page.
- The pay page gives no e-Transfer address. It asks people to write to us and says nothing was charged.
- Staff alert emails to that address are not queued. The bell and phone alerts work as before.

An address on another name, saved in Admin, Settings, works at once.

In the same release: the investor portal lists the release notes from r49 on, and Details to fix shows Sales a distributor without the link to a page Sales may not open.

Rollback: the previous image runs on this schema.
