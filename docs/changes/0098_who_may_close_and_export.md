# 0098: Who closes a To do, who exports contacts, who sold the slot

Found by the security check (docs/security/audit-2026-12.md) and the money journeys.

- A To do that names a role is closed by that role or an Admin.
- The export of advertisers (names, emails, phones) is for Sales and Admin, as leads already were.
- Finance can close the "what is new" panel.
- The salesperson who sends the first quote is kept on the slot and gets half of its tip; an Admin can change it. Slots quoted before are filled in from the audit log. An extra run keeps its salesperson.
- The refund To do of a cancelled slot stays until the refunds asked for cover it.
- Account 1000 is called Card processor balance.

Tests: `db/tests/98_roles_and_exports.sql` (tries every staff action as every role). Rollback: none needed.
