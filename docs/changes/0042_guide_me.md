# 0042 Guide me

- What: the kit's `sql/guide-me.sql.tmpl` as it is (staff table `app.staff`, Admin `s.owner or s.role = 'admin'`); advertisers are person kind `advertiser`. The three Guide me functions join the pinned server-role list in `db/tests/02_security.sql`.
- Screens: Guide me in the staff header (every role) and on the advertiser's account page; `/api/guide-me` (staff, or `?as=advertiser`), as the Almash site has it.
- Step files: `src/features/guide-me/flows/*.json`, checked by `tests/unit/guide-me-flows.test.ts` (kit `checkFlows`); coverage in `docs/guide-me-coverage.md`.
- Tests: `db/tests/29_guide_me.sql` (the kit's test, browser roles checked by their grants).
