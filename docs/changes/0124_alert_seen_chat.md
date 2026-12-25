# 0124: a chat somebody opened has no number any more (almash REQ-112)

Migration `db/migrations/0124_alert_seen_chat.sql`, from the kit's `alert-seen.sql.tmpl` (0.72.0). Tests: `db/tests/39_alert_seen.sql`, `db/tests/99_alerts_seen.sql`.

Migration 0109 already made an alert read once its owner opened it or the page it points at. New:

- A live chat that one staff member opened counts for nobody, and its alerts are read for everybody, until the visitor writes again. It still says it waits until somebody replies. A role agent that reads a chat opens nothing.
- The number on Live chat in the menu, on the website and in the app, is the chats that wait with something nobody opened.
- In the app, opening a page reads the alerts that point at it, as on the website (`POST /api/m/v1/staff/seen`).
- The website uses the kit's `alerts/seen` parts; its own copy is gone. A tab in the background reads nothing until somebody looks at it.

Rollback: the previous image runs on this schema.
