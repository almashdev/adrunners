# 0104: every offer on every page, and Toronto (almash REQ-012)

Migration `db/migrations/0104_offers_everywhere.sql`. Tests: `db/tests/13_seo.sql`, `db/tests/91_runs_print_desk.sql`, `tests/unit/seo-grid.test.ts`, `tests/unit/staff-views.test.ts`.

- **Toronto.** `/distribution/<service>/toronto` answers with the Etobicoke runs and says that is the part of the city we deliver in today. It is indexed under the same rule as every area.
- **Every offer on every page.** One list (`OFFERS` in `src/features/site/home-copy.ts`) is the bar above the footer of every page and is in the app's menu.
- **New pages.** `/services`: printing only, delivery only, or both, for door hangers and flyers, in every Canadian place.
- **Removed.** Door jamb and direct mail campaign pages. They are not on the rate card. The comparison with direct mail stays. Their addresses go to door hangers and flyers with one permanent redirect.
- **"Coming soon"** is gone from Etobicoke and the neighbourhoods of the Greater Toronto Area.
- Home, areas, menu, share picture and pricing name flyers as well as door hangers. An area text an Admin changed is kept.
- **A fault fixed.** The request form showed a price for printing and delivery but saved the request as delivery only. The print desk and the suggested quote would have left the printing out. The form, on the site and in the app, now asks "Print and deliver" or "Delivery only", and saves what it priced.
- **Delivery only.** A customer who brings printed pieces is never asked for artwork: no reminder, no To-do, no count. Their pages, the booking email and the staff next step ask for the pieces. Book the next run keeps the choice.
- **Guide and Academy.** New lessons on agents, repeat savings, delivery only, results, the live map, closed payment links and tips. Lessons that named an old button are corrected.
- **Investor deck.** The newest release note is the first under Latest updates.
- Five new answers on the questions page: proof of delivery, no flyers signs, your own pieces, the smallest order and how long it takes.

Rollback: the previous image runs on this schema. It would show Toronto as "covered by our Etobicoke run".
