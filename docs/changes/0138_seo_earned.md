# 0138: pages people found stay in search (almash REQ-112, kit 0.87.1)

- `seo_earned`: every page with a click, or with 5 showings at average place 20 or better, is remembered for good. A trigger on the daily Search Console read fills it. Such a page stays open to search and stands in a sitemap, also when a gate would hide it. Never one that is gone, moved or written another way. The list stays empty until Search Console is connected.
- The page of a place (`/in/<place>`) now shows the facts we hold about the place. They were meant to stand there and never did.
- Backward compatible: the site before this one never asks for the list. Undo: put the previous site version back; the table may stay.

Migration: 0138_seo_earned.sql. Test: db/tests/16_seo_admin.sql, tests/unit/seo-grid.test.ts.
