# 0127: a visitor who asks for a person waits again (almash REQ-050)

Migration `db/migrations/0127_handoff_waits.sql`, from kit 0.73.3. Test: `db/tests/48_reply_watch.sql`.

An automatic answer closed a chat in the reply watch. When the visitor then asked for a person, the watch ignored it, so no To do opened after ten minutes. Now the chat waits again from that moment.

In the same release: Admin, Settings, the change log reads as sentences (website and app), and the Save button of Visitors is easy to read.

Rollback: the previous image runs on this schema.
