# Moving to a new domain

One setting decides the domain on each side:

| Side | Where | What follows it |
|---|---|---|
| Website | `SITE_DOMAIN` in the server environment (default: `DEFAULT_DOMAIN` in `src/lib/domain.ts`) | canonical links, sitemaps, robots, llms.txt, share images, printed flyers, partner links, sign-in return addresses, search tools |
| Phone app | `domain` in `apps/adrunners-native/brand.json` | the API address, universal links, links that open the site |
| Database | Admin, Settings: website address, support email, sender, staff alert email, e-Transfer email | emails, the pay page, the footer. Settings shows a red box while any of them names another domain |

`node scripts/set-domain.mjs <new domain>` changes both defaults and every text that cannot read them (store listings, email samples, guides, tests), then checks that none is left. Add `--dry` to see the list first.

## While we have no address of our own

`adrunners.ca` was lost in July 2026. While the saved website address still is that name, nothing we hand out carries it: My page, referral links and flyers, QR codes and the link of a document to sign show "Our web address is being set up", and the content calendar holds (captions without a link, no approving). The test is `app.own_address()` in the database (migration 0112). It lives there because `scripts/set-domain.mjs` rewrites the old name in the code and never in `db/`. Step 8 lifts it: no code change.

## Go-live order

1. Buy the domain. Add it to Cloudflare and switch the nameservers.
2. DNS: point the name and `www` at the Almash server (proxied).
3. Email: verify the domain and `mail.<domain>` with the email provider (SPF, DKIM, DMARC). Create the `sales@` mailbox and send it a test message. Do this before step 8.
4. Run `node scripts/set-domain.mjs <new domain>`, then `npm run verify`. Commit, review, merge.
5. Server environment: `SITE_DOMAIN=<new domain>` and `APP_URL=https://<new domain>`. Add the name to the Caddy site block; send `www` to the bare name.
6. Outside services that keep a list of allowed addresses: the sign-in service (site address and `/auth/callback`), Google sign-in, Turnstile, the card processor's webhook and allowed domain, the Search Console callback `/staff/seo/callback`, the hub's address for this business.
7. Deploy. Open `/api/health`, `/robots.txt`, `/sitemap.xml` and a page's share image: each must name the new domain.
8. Admin, Settings: press "Use ..." on each line of the red box, **Website address** first. That saves it in the database, and links, QR codes and the content calendar work from that moment. Open My page and the Content calendar and check that both show the new address. Posts that were approved before the move wait in the calendar: approve them again. Artwork made in the designer while the address was missing has a code that opens the advertiser's own web address and is not counted: make it again before print if they want scans counted. Keep the e-Transfer email on an address that can receive transfers now.
9. Send yourself a sign-in link and a slot request. Check the sender and every link in both emails.
10. Search Console and Bing: add the new property, set `GOOGLE_SITE_VERIFICATION` and `BING_SITE_VERIFICATION`, send the sitemap. If we ever hold the old domain again, redirect every address (301) and use the change of address tool.
11. Phone app: build and submit both apps. Universal links need the new domain live first (`/.well-known/apple-app-site-association` and `assetlinks.json`). Change the store support, marketing and privacy addresses.
12. Partner flyers and QR codes made before the move carry the old address: print them again.
