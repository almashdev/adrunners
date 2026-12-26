# 0149: every page is offered to search, and pages people found stay (almash REQ-112, REQ-134, kit 0.93.2)

- `seo_earned`: every page with a click, or with 5 showings at average place 20 or better, is remembered for good. A trigger on the daily Search Console read fills it. Such a page stays open to search and stands in a sitemap, also when a gate would hide it. Never one that is gone, moved or written another way. The list stays empty until Search Console is connected.
- The page of a place (`/in/<place>`) now shows the facts we hold about the place. They were meant to stand there and never did.
- Every page of the search grid and every service page (`/distribution/<service>/<place>`) says index and stands in a sitemap file: 20.0 million pages in 404 files, the strongest first. Nothing is held back for few figures, no open run or a place outside our area; such a page says so. An address written with a synonym moves to the plain one.
- The setting `place_quality_gate` is gone. The switch `seo_index_ar1` (Index the service in area pages) stays.
- No two pages of one place share a title.
- Backward compatible: the site before this one never asks for the list. Undo: put the previous site version back; the table may stay.

Migration: 0149_seo_earned.sql. Test: db/tests/13_seo.sql, db/tests/16_seo_admin.sql, scripts/smoke.ts (random pages of every sitemap file), tests/unit/seo-grid.test.ts.

Guide: none, no step of an advertiser, distributor or staff member changed.

After the independent review: the service pages are always in the sitemap and keep their last good list when a read fails, the list of found pages is read only while an Admin keeps the service pages out, and a link between two areas goes straight to the one page.
