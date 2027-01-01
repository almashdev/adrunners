# 0176: emails and leads, wave 1 (REQ-150)

**Why.** Many moments had no email, or nobody on the team was told. Timing and guards follow the reference platform.

| Who | Moment | Code | Once per |
| --- | --- | --- | --- |
| Advertiser | quote unpaid: 1 hour after they began to pay, else `quote_unfinished_hours` | `advertiser_quote_unfinished` | quote |
| Advertiser | staff ask a question | `advertiser_request_needs_info` | question |
| Advertiser | request declined, quote withdrawn | `advertiser_request_declined`, `advertiser_quote_withdrawn` | request |
| Advertiser | `run_soon_days` before the run | `advertiser_run_soon` | run date |
| Advertiser | new run date proposed, one reminder, ended | `advertiser_change_proposed`, `advertiser_change_proposal_expired` | offer |
| Sales | nobody took a lead: again after `lead_alert_again_minutes`, each wait twice as long | alert `lead_unassigned` | wait |
| Sales | a lead at `lead_hot_score` is back on the site | alert `lead_hot` | 24 hours |
| Distributor | wants to deliver, answer, welcome | `distributor_application_received`, `distributor_declined`, `distributor_approved` | person |
| Distributor | first route on, route approved, week | `distributor_first_live`, `distributor_route_approved`, `distributor_week` | route, week |
| Distributor | new rate, new terms, `distributor_notice_days` ahead | `distributor_rate_changed`, `distributor_terms_updated` | change |

**Rules.**
- A cancellation with money in keeps its own email and its refund. Decline and withdraw are refused once money is in.
- A lower rate for a distributor who has worked waits for the notice. Doors of an earlier day keep the rate of that day.
- Who picks **Deliver for AdRunners** on the contact form goes to Operations, not to Sales. Operations can give them back to Sales. The application itself stays in the central hub.
- Only an unmistakable pitch, code or bank notice is kept as Spam: no alert, no To do, no email. One buying word keeps it a lead. Staff take a lead out with **Not spam**.
- A distributor without an email address: Operations get a To do to tell them of a new rate or new terms.
- An email or a text that staff write is refused when it holds a phone number or an address that is not ours or the reader's own.
- On the first run nothing goes to people whose moment is long past: quotes of the last days only, and distributors who worked before are marked as told.

**Roles.** Sales and Admin: question, decline, run date. Operations and Admin: people who want to deliver. Admin: rate and terms. Website and app.

Test: `db/tests/99_zzzz_emails_leads.sql`.
