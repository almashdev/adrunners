# 0111: our own web address (almash REQ-008)

Migration `db/migrations/0111_own_address.sql`. Tests: `db/tests/99_own_address.sql`, `tests/unit/set-domain.test.ts`, `tests/unit/mobile-partner.test.ts`, `tests/unit/staff-pages.test.ts`, `tests/unit/design.test.ts`.

`adrunners.ca` belongs to someone else since July 2026. While the saved website address (`site_origin`) is that name:

- the content calendar holds: approving and marking as posted are refused by a trigger for every writer (site, app, hub), approved posts went back to waiting, captions show without a link;
- My page, a referral partner's link and flyer, the QR code of a booking and the private link of a document show "Our web address is being set up. Links and codes come back when it is ready.";
- a design put on a request gets a code to the advertiser's own web address instead of the counted one.

`app.own_address()` is the one test, and the site reads its answer from `app.site_data()` (`own_address`). A caption keeps the place of our address as `{site}`, written out when it is read. Saving a new website address in Settings brings all of it back: see `docs/hosting/domain-switch.md`.

Not held: emails and texts. They keep their links, all from the same setting, because a person needs the link in a sign-in or quote email.

Changed on the way: the partner flyer, the content calendar, the designer and the own-domain steps on My page now take the address from this setting. Before, they used the server's or the browser's address.

Rollback: the previous image runs on this schema. It shows the old address again, and the calendar still refuses to approve.
