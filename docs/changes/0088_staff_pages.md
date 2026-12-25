# 0088: Staff pages and plans

Every active person in Sales can have a public page at `/p/<handle>`: who they are, the areas and planned runs they sell, and a form. It is built from the kit's `personal-page` and `plans` templates; the brand's own part is at the end of the migration.

**Who.** The subject is the staff id. `app.page_subject_ok` asks for an active person with the Sales role, so a suspended person's page is gone at once and a plan that is running stops at the end of the paid month. Admin sees every page, takes one down with a reason, and includes Pro without charge.

**What a page may show.** `app.page_items_ok` accepts an active area or a planned run in the future with an open slot. The public page leaves out a run that is over or full.

**Leads and bookings.** The form makes a lead owned by that person. A visit sets a cookie; the next request, quote or enquiry goes through `app.page_credit`: the lead and its bookings are given to the person (`slot_booking.assignee_staff_id`) and the booking keeps `via_page`. No money rule was added: there is no commission function on a booking today.

**Plans.** Free: the address on this site, the badge line, 10 areas and runs. Pro: CA$15 a month with HST in the price, own domain, no badge, no limit. All of it is the settings row `app.setting` that Admin edits on Staff pages. Paid through `/pay/<token>`, renewed by the minute tick, booked to account 4020. A payment that came twice becomes a To-do for Finance; nothing is refunded by the system.

**Own domains.** `app.page_host_allowed` says yes only for a proven domain of a live page whose plan has it. `/internal/tls-allowed` answers Caddy, `src/proxy.ts` shows the page there and nothing else of the site. Names of this site are refused in the database and never looked up by the proxy.

Tests: `db/tests/86_staff_pages.sql`, `tests/e2e/staff-pages.spec.ts`. Rollback: the previous image does not read the new tables; `via_page` is a new nullable column.
