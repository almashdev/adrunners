# 0123: a long message's preview shows that more follows (almash REQ-116)

Migration `db/migrations/0123_preview_ends.sql`. Test: `db/tests/34_unanswered.sql`.

Previews on the Unanswered desk and in "Do this next" stopped at 140 characters in the middle of a word. They now end in three dots.

Rollback: the previous image runs on this schema.
