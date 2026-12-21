# 0075: content freshness (almash REQ-110, AdRunners REQ-028)

- Note dates: trigger `note_post_content_touch` (kit `app.content_touch`). `updated_at` moves only when title, description or body changes; a hand-edited date, or a save with the same text, leaves it as it was.
- Stale winners: a note with 3 or more Search Console clicks in 28 days and no content change for 180 days joins `app.gsc_rewrite_queue` with reason `stale`. `app.gsc_sync_begin` returns `content_dates` (`/notes/<slug>`); `app.gsc_sync_finish` accepts the reason; `/staff/seo` says why in words (`rewriteReasonText`).
- Kit 0.44.2. Test: db/tests/99_content_freshness.sql. Schema marker 0075.
