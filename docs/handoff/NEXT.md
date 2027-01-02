# AdRunners: what is next

Written 2027-01-02. Fresh session per release, seeded from `docs/knowledge-base.md`.

## What is live

- Nothing is open to the public yet. There is no web address: `adrunners.ca` belongs to someone else.
- The site is on the Almash server at database step 0190. It passed its health check there on January 2, 2027. Each deploy is a manual run of `ci` on `main`.
- The iPhone and Android app is built in `apps/adrunners-native`. It is not in a store.
- Card payments, browser alerts and app alerts are off until their keys are set. Advertisers pay by e-Transfer.
- Every staff agent is off until the site has its address.
- Email to the business is not taken in until the mail intake is switched on (`MAIL_IN_SECRET`, `docs/changes/0179_one_inbox.md`).

## Waiting for the owner

1. A web address. Then `docs/hosting/domain-switch.md`.
2. The Turnstile (bot check) keys.
3. The Airwallex keys, for card payments.
4. The web push keys, for browser alerts.
5. The app store accounts (Apple and Google) and the Firebase key (`docs/apps/publish.md`).
6. The social accounts.
7. Three decisions:
   - The pay rate for distributors. It is CA$70 per 1,000 doors delivered until changed (Settings).
   - The CA$15 a month staff page plan is sold by card inside the app. Keep it there, or sell it on the website only (the app stores have their own rules for paid plans).
   - Whether payouts may be sent without an Admin click. Today an Admin approves each one.

Older owner steps that depend on the address (email records, hub sign-in, search, legal review) are in `OWNER_STEPS.md`.

## Being built

Call booking, calendar invites, sign-in notices, invoices to anyone, gift cards, distributor documents, recruiting outreach, call before message, address fill-in, staff home design, guided tours.

## Not built yet

The status of every first release row is in `BUILD_PLAN.md` ("not built" and "part"). The list across all businesses is almash `docs/almash-port/carry-over.json` (`node scripts/check-carry-over.mjs --open adrunners`).

## Standing rules

- Every Admin upgrade also goes to the staff roles it concerns.
- A change to a screen that a guide describes changes the guide in the same release (`npm run learn:check` is in CI).
- Queue new requests into the next release; one combined CI run per release.
- A fix to the live site ships as a hotfix, as soon as the full checks pass.
