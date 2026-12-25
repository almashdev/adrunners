# 0115: alerts that reached nobody

Migration `db/migrations/0115_alert_rules.sql`. Test: `db/tests/99_zz_alert_rules.sql`, which fails when any function raises an alert without a rule.

`app.alert_raise` does nothing when its name has no rule. Four names had none: `missed_call`, `text_in` (Admin, Sales), `artwork_received` (Admin, Sales, Operations) and `gsc_reconnect` (Admin). They have one now, and an Admin can change them in Settings.

`lead_unassigned` had a rule and was never raised. `app.leads_waiting()` raises it once per lead with no owner and no answer after `lead_unassigned_minutes` (Settings, 10), for leads of the last two days. The job runs every 5 minutes.

Rollback: the previous image runs on this schema.
