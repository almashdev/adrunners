# 0090: Campaign pages

One fast page for one campaign at `/c/<slug>` (`app.landing_page`): headline, offer, points, logo, photo, offer code, hours, call, directions and a contact form. Not in search results. The advertiser writes it on their request page or in the app; staff can write it for them on the booking.

**Checked before it is seen.** Publish sends a first page to staff (To-do "Check the campaign page of AR-..."). After it is live, an edit opens the same To-do and the page stays up as it was checked (`landing_page.live`) until staff approve the change. Staff can send it back with a note. After its last day the page says the offer has ended, with the business name and phone only.

**Enquiries** (`app.landing_enquiry`) go to the advertiser by email and are listed on their request. Consent words come from `landing_consent`, a bot check and a limit per address guard the form, and rows are deleted after `landing_enquiry_keep_days`. Staff see the count, not the people. Deleting an account takes its pages and enquiries with it.

Settings: `landing_on`, `landing_consent`, `landing_enquiry_keep_days`. Tests: `db/tests/88_landing_pages.sql`, `tests/e2e/results.spec.ts`. Rollback: safe, the previous image ignores both tables.

**After the second review (Dec 25).** What staff take down or send back is checked again before it returns: the checked copy is dropped. Staff approve the pictures they saw: when one changed in between, the approval is refused.
