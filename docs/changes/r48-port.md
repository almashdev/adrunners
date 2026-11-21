# Change record: R48 port (migrations 0032 to 0034)

| Migration | What | Source |
|---|---|---|
| 0032_ledger | The in-house double-entry ledger: chart of accounts, journal, month lock, posting for payments, refunds, manual payments, payouts and chargebacks, reports, GST/HST return, the Finance and Admin door entries, host helpers (`me`, `need_role`, `staff_emails`, one-argument settings), `todo.subject` | `packages/ledger` (from Ajar 0058 and 0072), new for AdRunners: `ledger_parts` splits a slot payment into printing (4010), distribution (4000) and HST (2100) by the setting `ledger_print_share_bp` |
| 0033_mobile_app | Native app sessions (opaque bearer token, SHA-256 only, five phones, 90 days) and phone alert registrations | Ajar mobile API, adapted; new for AdRunners |
| 0034_learn_content | Staff guide chapter for Accounting | `npm run learn:migration` |

No reference platform row covers any of these; they are new builds, ported in shape from the Ajar build.
