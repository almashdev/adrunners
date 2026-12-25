# 0114: the widget, the Lock Screen card and the icon menu (almash REQ-120)

Migration `db/migrations/0114_glance.sql` (kit template `glance.sql.tmpl`, kit 0.66.1). Tests: `db/tests/99_glance.sql`, `tests/unit/mobile-glance.test.ts`, `tests/unit/sim-site.test.ts`, `apps/adrunners-native/src/glance.test.ts`.

- `app.glance_facts(who)` answers the facts of one person: `advertiser:<auth id>`, `distributor:<id>` or `staff:<id>`. A person whose access ended gets nothing. The words are made in one place, `src/features/mobile/glance-view.ts`, from fixed phrases with a request number, a count or a day. The kit takes out anything else.
- Routes: `POST /api/m/v1/glance`, `/partner/glance`, `/staff/glance`, each with `/card` where a card can stand (not staff), and `/glance/forget`. The phone's Firebase address is the field `phone`, because `token` is a distributor's private link.
- A change of a route or a run asks for a new look; the minute job `glance` starts, renews and ends cards. A phone is forgotten when the distributor's link closes or runs out (`glance_links_check`), when the advertiser signs out on the phone or everywhere, and when another person signs in on it.
- App 1.1.0: `src/glance.ts`, `src/widgets/`, `src/quick.ts` (icon menu). Older versions get no card (`GLANCE_MIN_APP`).
- `docs/notifications/map.json` says for each notification what a phone shows and what a tap opens. CI checks it (`npm run check:notifications`).

Owner steps: none on the server beyond the Firebase key the alerts already wait for. The store build needs a second profile for the widget (`docs/apps/publish.md`).

Rollback: the previous image runs on this schema. Phones keep the last widget until the next look.
