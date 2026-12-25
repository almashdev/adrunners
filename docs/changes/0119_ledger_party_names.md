# 0119: Accounting names who is owed (almash REQ-120)

Migration `db/migrations/0119_ledger_party_names.sql`. Tests: `db/tests/22_ledger.sql` (every report opens), `db/tests/42_distributor_payouts.sql`.

"Payouts owed" on Accounting failed for everyone. It read a column that the advertiser table does not have. The general ledger had a quieter fault: its Party column showed the account's name instead of the person's. Both reports now ask `app.ledger_party`, which knows distributors, suppliers, staff and advertisers.

The old test had the name of the report and never opened it. It now opens every report as Finance.

Rollback: the previous image runs on this schema.
