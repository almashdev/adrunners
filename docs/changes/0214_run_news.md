# 0214: new run dates and new areas by email (REQ-150)

**Why.** Somebody who looked for a date in an area and found none had no way to hear about the next one.

**What.**

- `app.run_news`, `app.run_news_area`, `app.run_news_told`: who asked, for which areas, and what they were told. Row level security, no grants.
- The form stores what was typed in `asked`. It counts only after the person presses the button behind the signed link in our email. Opening the link changes nothing.
- This yes is for run dates only. It is not a yes to offers: `app.contact_consent` is not touched, and outreach (`app.recruit_next`) still sees an earlier no.
- `app.area.opened_at`: the day an area opened for the first time. Areas that are open now are not news.
- One email for everything new, from 10 to 17 Toronto time, at most one a day for each person. A run or an area is marked in the same step that queues the email.
- One press in the email stops all our marketing email. The page behind the link stops only this one. A deleted account leaves nothing here, and the data download has it.

**Settings.** `run_news_on`, false. It also waits for our own web address and our mailing address (`app.greeting_hold`).

**Limits.** 10 tries an hour for one address on the web, 3 confirmation emails a day for one email address. The answer is the same for every address.

**Emails.** New: `advertiser_run_news_confirm` (transactional), `advertiser_run_news` (marketing). Tick job `run_news`.

**Old rows.** `opened_at` is filled for the areas that are open. Nobody is added to the list.

**Tests.** `db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_site_round.sql`, `tests/unit/site-round.test.ts`, `tests/e2e/site-round.spec.ts`.

**Undo.** Set `run_news_on` to false.

**Second reading.** An earlier unsubscribe stays: a person who confirms run dates gets that email only (`app.run_news_address_ok`).
