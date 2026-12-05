# AdRunners: owner steps still open

> **REQ-064 (Dec 5 2026): cards run on one joint Airwallex account; nothing runs on Stripe.** Skip every Stripe step below. Instead (the owner does these, nothing is typed for him): in Airwallex make an API client id and key scoped to Payment Acceptance with the server IP allowed, add a webhook to `https://adrunners.ca/api/webhooks/airwallex` for the payment_intent events and copy its secret; put `PAYMENTS_PROVIDER=airwallex`, `AIRWALLEX_CLIENT_ID`, `AIRWALLEX_API_KEY`, `AIRWALLEX_WEBHOOK_SECRET` in the server env file (`AIRWALLEX_ENV=demo` for the sandbox), redeploy, then add the Apple Pay domain file Airwallex gives. Until then cards are off and every pay page shows the Interac e-Transfer steps. Payouts are sent by e-Transfer from Admin To dos (no payout accounts). Helcim stays selectable (`PAYMENTS_PROVIDER=helcim`) until Airwallex is live. Full steps: almash docs/almash-port/airwallex.md.


One line each, the exact button. Everything else is done or waits on these. Nothing here was started in a browser.

## Before the site can go live (R1)

1. **Domain.** Confirm `adrunners.ca` is the domain. If it is not on Cloudflare yet: at the registrar, change the two nameservers to the ones given at cutover (2 minutes).
2. **GitHub.** Connect the `almashdev/adrunners` repository so this code can be pushed there (it lives in a local repository on the build machine today).
3. **Hub sign-in.** Open the hub, approve your own AdRunners Admin membership, and set the break-glass password with its second step.
4. **Amazon SES.** Only if the Almash AWS key was not pasted at hub setup: paste it once and submit the SES production access form.
5. **Resend.** Paste the API key of the AdRunners Resend account. It is used for marketing email only; confirmations go through Amazon SES.
6. **Phone number.** Confirm the shared line's number in the hub. The old site's number differs from it by one digit, so no phone number is shown on the site until the hub provides it. The site reads the number from the hub every 15 minutes; Call and Text buttons appear by themselves.
7. **Legal.** Have the privacy policy and the terms read by the lawyer, then tell Claude "approved" or send the changes. Drafts are live at `/privacy` and `/terms`.
8. **Search Console.** After the domain is on the server: Admin > Settings, Staff > SEO, click **Connect Google Search Console** and pick the Google account that owns the property. The button appears once the Google client id and secret are on the server (step 12 makes the client).

## To turn search pages on (they stay noindex until then)

9. **Area figures.** Admin > Settings > Areas: fill households, houses and the source for each area (Statistics Canada, Census 2021), and send the postal areas (first three characters) each area covers. A search page is indexed only with real figures and an open run.
10. **Service list.** Confirm which of these you sell beyond door hangers, flyers and print and deliver: postcard drops, menu drops, just listed cards, campaign literature, product sampling, shared coupon pack, bag drops, GPS verified drops. Each one confirmed is switched on.
10a. **Place figures.** Staff > Places: for each municipality you deliver to, enter the population, the latitude and longitude and the source (for example "Statistics Canada, 2021 Census"). The list comes from the province with no figures, and the site never fills one in by itself. A place page stays out of search until its figures have a source.
10b. **Places you serve.** Staff > Places: link each municipality to the delivery area that covers it (Mississauga, Oakville, Brampton and Burlington are linked already; Etobicoke is part of Toronto and keeps its own page).

## Before R2 (payments and advertiser accounts)

11. **Stripe.** Create or sign in to the AdRunners Stripe account, accept the terms, enter the business details and the payout bank account. Then in Developers > API keys, make a restricted key, and in Developers > Webhooks add `https://adrunners.ca/api/webhooks/stripe` with the events `payment_intent.succeeded`, `payment_intent.amount_capturable_updated`, `payment_intent.payment_failed`, `charge.refunded`, `refund.created`, `refund.updated`, `charge.dispute.created`. Paste the three values once when asked; they go to the server env as `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` and `STRIPE_PUBLISHABLE_KEY`, with `PAYMENTS_PROVIDER=stripe`. Until then the pay page asks advertisers to reply for another way to pay; nothing is faked.
11a. **Terms.** Read the new terms sections (quotes and payment, proofs, cancellations and refunds) at `/terms#advertising` with the lawyer, or tell Claude "approved". The refund rule written is: full refund before the proof is approved, distribution part after, none once the run is out.
11a2. **R2 part 2 defaults.** Confirm or change in Admin > Settings: bundle savings, late-booking extras, the 30 percent discount cap, the 50 percent refund after a proof is approved, payment limits (Finance $5,000, Admin $20,000), and the discount game prizes. The full list is in `docs/releases/r2.md`, "Defaults to confirm". Have the lawyer read the advertising terms advertisers now sign (the text is in `db/migrations/0029_campaigns_terms_changes.sql` and on `/terms`).
11b. **Review link (optional).** Admin > Settings > brand: paste the Google review link in "Where a finished campaign asks for a review" to add a review button to the delivered email.
12. **Google sign-in.** Sign in to Google once when asked, so the OAuth client for advertiser Google sign-in and for Search Console can be made. Then Admin > Settings > Signin: switch "Advertisers may sign in with Google" on.

## Before R2a (apps)

13. **Store accounts.** D-U-N-S number for Almash Corp (free, about 5 business days; skip if already done for another Almash app), then Apple Developer Program (organisation, 99 USD a year) and Google Play Console (organisation, 25 USD once), both under Almash Corp and not any other brand's account. Then sign in to Firebase once so the project and its Android and iPhone keys can be made. Everything else (the EAS build, the store listing, the screenshots) is Claude's work.
13a. **App art.** Send or approve the final 1024 pixel app icon and splash. The files in `apps/adrunners-native/assets` are the site's 512 pixel icon.

## R48 port: new owner steps

14. **Accounting defaults.** In Staff, Settings, Payments: confirm the share of a slot price booked as printing revenue (50 percent today, the rest is distribution) and the card fee booked on each card payment (2.9 percent plus 30 cents). Have your accountant look at the first monthly statement (it arrives by email on the 1st) before the first month is closed.
15. **Branded mail (BIMI).** The logo file for it is ready at `/bimi.svg`. Claude adds the SPF, DKIM, DMARC and BIMI records by API once step 1 is done. Showing the logo in Gmail needs a Verified Mark Certificate, which is a paid certificate (about 1,000 to 1,500 USD a year) and needs the AdRunners trademark or a registered mark: say "buy it" or "skip it". Apple Mail needs an Apple Business Connect listing: sign in at businessconnect.apple.com with the Almash Apple ID, add AdRunners, verify by phone or email (Claude fills in every field and tells you the code).
16. **First look at the build.** Open the draft pull request on GitHub and check that the CI run is green. Claude fixes anything red; nothing for you to do unless it asks.
