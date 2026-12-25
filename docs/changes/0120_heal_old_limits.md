# 0120: self-healing clears old limits again (almash REQ-116)

Migration `db/migrations/0120_heal_old_limits.sql`. Test: `db/tests/99_self_heal_known_fix.sql`.

The step named a column that does not exist and failed each time it ran. It now removes a count when its own window is over.

Rollback: the previous image runs on this schema.
