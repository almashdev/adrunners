# AdRunners: owner steps still open

One line each, the exact button. Everything else is done or waits on these. Nothing here was started in a browser.

## Before the site can go live (R1)

1. **Domain.** Confirm `adrunners.ca` is the domain. If it is not on Cloudflare yet: at the registrar, change the two nameservers to the ones given at cutover (2 minutes).
2. **GitHub.** Connect the `almashdev/adrunners` repository so this code can be pushed there (it lives in a local repository on the build machine today).
3. **Hub sign-in.** Open the hub, approve your own AdRunners Admin membership, and set the break-glass password with its second step.
4. **Amazon SES.** Only if the Almash AWS key was not pasted at hub setup: paste it once and submit the SES production access form.
5. **Resend.** Paste the API key of the AdRunners Resend account (fallback for confirmations).
6. **Phone number.** Confirm the shared line's number in the hub. The old site's number differs from it by one digit, so no phone number is shown on the site until Admin > Settings > Brand > Shared phone line is filled.
7. **Legal.** Have the privacy policy and the terms read by the lawyer, then tell Claude "approved" or send the changes. Drafts are live at `/privacy` and `/terms`.
8. **Search Console.** After the domain is on the server: Admin > Settings, click Connect Google Search Console (ships with the SEO admin page in R5; the tables are ready).

## To turn search pages on (they stay noindex until then)

9. **Area figures.** Admin > Settings > Areas: fill households, houses and the source for each area (Statistics Canada, Census 2021), and send the postal areas (first three characters) each area covers. A search page is indexed only with real figures and an open run.
10. **Service list.** Confirm which of these you sell beyond door hangers, flyers and print and deliver: postcard drops, menu drops, just listed cards, campaign literature, product sampling, shared coupon pack, bag drops, GPS verified drops. Each one confirmed is switched on.

## Before R2 (payments and advertiser accounts)

11. **Stripe.** Create or sign in to the AdRunners Stripe account, accept the terms, enter the business details and the payout bank account.
12. **Google sign-in.** Sign in to Google once when asked, so the OAuth client for advertiser Google sign-in can be made.

## Before R2a (apps)

13. D-U-N-S number for Almash Corp, Apple Developer Program (organisation), Google Play Console (organisation), Firebase project sign-in. Skip any already done for another Almash app.
