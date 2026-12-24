# 0084: the Live map on the Visitors page (REQ-112), from kit 0.54.0

Migrations `db/migrations/0084_live_map.sql` and `0085_learn_content.sql` (the guide text). Test: `db/tests/98_live_map.sql`, `scripts/smoke.ts`.

- **Visitors** opens with the kit's street map: visitors now, today and in the last 7 days, with leads and slot requests. The list of the last 24 hours (signals, where they came from) and Lens stay under it.
- **Who may read it.** The door gave the visitor list to every staff role. It is for Sales and Admin now, in the database, in the menu, on the page and in the phone app. Operations and Finance keep the number on the overview.
- **Live.** Nothing told an open Visitors page about a new visit. `app.visit_seen` does.
- `app.visit_live` keeps one row a visit for 8 days: the daily key, the page without its query and the place to about 1 km. `job_visitor_purge` removes old ones. Visits of the last days were copied without a place, which was never kept.
- An open page sends a sign every 45 seconds, so "now" means the last 2 minutes (it was 5). Staff on the public site are not visitors.
- A slot request stands where its visit was, or on the town it is delivered in.
- Finance can mark **What's new** as seen. The door refused it, so the note came back on every page.
- `GET /internal/v1/live-map` gives the hub the same answer, for an administrator there.
- `prebuild` copies the map's files to `public/live-map/`. The street tiles come from the server at `/live-map/tiles/`; without them the map draws its own outlines.
- The phone app keeps its list: the map's native module needs Expo 58 and this app is on 54.

Rollback: the previous image runs on this schema. "Visitors now" reads 0 on it, as it does not send the new signs.

## For Sales

- **Visitors** opens with a live map of visitors, leads and slot requests.

## For Admin

- **Visitors** opens with a live map of visitors, leads and slot requests. Operations and Finance no longer open that page.
