# 0109: alerts read by opening them, uploads that retry (REQ-1081, REQ-1372, REQ-1312)

- `app.alert_seen(staff, ids, path)`: a staff member's own alerts read by opening them or the page they point at. Not audited: it changes only what that person has seen.
- A closed To do, or a text thread read by anyone, reads the alerts about that record for everyone.
- `staff_read alerts` also carries every unread alert (up to 200). `alert_read` takes `ids`.
- `app.artwork_add`: the same file from the same sender within 10 minutes is kept once, so a retried upload adds nothing.
