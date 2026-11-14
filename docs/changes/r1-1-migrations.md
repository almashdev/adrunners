# R1.1 migrations: 0021 release 44 port (Sales read their own leads, calls on the shared line)

Release: R1.1. Migration `db/migrations/0021_r44_port.sql`, DB test `db/tests/18_r44_port.sql`. Kit 0.1.4 re-vendored.

- A Sales person sees the leads they own and the open pool they may take, never a lead someone else owns, and cannot take one from a colleague (`app.lead_seen`, through `pg_temp.patch_fn` on the lead list and the door's take and status). Admin, Ops and Finance keep the whole list. The hub's lead list follows the rule for a Sales actor (`only_owner`).
- **Call** on a lead someone owns and on a slot booking places the call in the Almash hub's browser phone from the shared number (kit `requestHubCall`, hub `POST /internal/v1/comms/call`). The `tel:` links that used the staff member's own phone are gone everywhere in the staff portal. The number is read on the server (`app.call_target`; Sales only for a lead they own).

Source: the reference platform's release 44 (2790). Not here yet: payment capture (R2 payments), availability of run slots (R3), statements (R4), AI auto-reply stop (R5); rows in BUILD_PLAN.md "Release 44 port".
