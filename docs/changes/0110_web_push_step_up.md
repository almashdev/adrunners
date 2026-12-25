# 0110: alerts in a browser, and a second step for money (REQ-001, REQ-003, almash REQ-097)

Migration `db/migrations/0110_web_push_step_up.sql`. Tests: `db/tests/99_web_push.sql`, `tests/unit/web-push.test.ts`, `tests/unit/money-step-up.test.ts`, `apps/adrunners-native/src/screens/staff/staff.test.ts`.

## Alerts in a browser

Staff, advertisers and distributors turn alerts on with a button on **Email choices** or on the distributor's routes page. The browser is asked for permission only after that press.

- One sender. A browser is one more device in `app.push_device` (platform `web`), and its alerts leave through the same queue (`app.push_outbox`), topics and minute tick as the phone app. Nobody gets an alert in a browser that the phone would not get.
- New: a staff alert (`app.alert`) also goes to the staff member's browsers. The words are the alert rule's own label and "Open AdRunners to see it.": no name, number or amount. Digest alerts stay in the list.
- Quiet hours: an alert that is not urgent now waits until the person's quiet hours end, on phones too. Before, only texts waited.
- An address the push service answers with 404 or 410 is deleted. At most ten browsers for one person.
- "Alerts stopped in this browser": when the browser ended alerts that a person had turned on, they are set up again without a question if the browser still allows them. If not, a box says so with a button. The browser keeps one mark for this (a short code, no name).
- The worker (`public/alerts-sw.js`) shows alerts and opens their page. It has no fetch handler and keeps no pages.
- Policy check: `src/proxy.ts` already sends `worker-src 'self'` and `connect-src 'self'`. The browser itself talks to the push service, so nothing was opened. Only the four known push services are accepted as addresses, so the server never calls an address a visitor made up.

### Switch it on (once, on the server)

Without the keys the card is hidden and nothing else changes. The site reads:

| Name | Value |
| --- | --- |
| `VAPID_PUBLIC_KEY` | the public key; the browser gets it |
| `VAPID_PRIVATE_KEY` | the private key; it stays on the server |
| `VAPID_SUBJECT` | optional: a `mailto:` or `https:` contact for the push services. Empty: the site's address |

Make the pair once and keep it: a new pair ends every browser's alerts until its owner opens the site again. This writes both lines into the site's env file, shows nothing, and stops when a key is already there. Set `ENV_FILE` to the env file of the AdRunners container, then restart the container:

```
ENV_FILE=/path/to/adrunners.env node -e '
const fs = require("fs"), f = process.env.ENV_FILE;
if (/^VAPID_PRIVATE_KEY=./m.test(fs.readFileSync(f, "utf8"))) { console.log("The keys are already there."); process.exit(); }
const k = require("crypto").generateKeyPairSync("ec", { namedCurve: "prime256v1" }).privateKey.export({ format: "jwk" });
const b = (s) => Buffer.from(s, "base64url");
fs.appendFileSync(f, "\nVAPID_PUBLIC_KEY=" + Buffer.concat([Buffer.from([4]), b(k.x), b(k.y)]).toString("base64url") + "\nVAPID_PRIVATE_KEY=" + k.d + "\n");
console.log("Keys written.");'
```

## A phone that changes hands

When another person signs in on a phone or browser, the alerts that still wait for the person before are deleted. Alerts are cleared by the moment they were due: one that is a day late is not sent.

## A second step for money

A person who approves, sends or records money needs a second sign-in step from the last 15 minutes (the kit's `moneyAllowed`). The database still decides who may do it.

- Asked for: refunds (ask, approve, decline, try again, sent by hand), a payment or tip recorded by hand, booking a slot with money that came in on a closed link, a tip kept or paid through payroll, a distributor or partner payout approved or recorded, a checked bank account, the payout switch, a partner's earning, a supplier bill paid. Also a distributor or partner saved with another rate, payout method or payout email.
- Asked for too: pasting bank lines and matching a line to an e-Transfer an advertiser reported (both record its payment), and the settings for the e-Transfer address and the refund limit.
- Not asked for: preparing or cancelling a payout, quotes, price settings, promo codes, ledger entries and matching a bank line to a payment already recorded. None of these sends money or changes who gets it.
- The refusal has a button to `/sso/start?fresh=1`. The hub asks for the step again and the person comes back to the same page. The callback refuses an older step. Nothing typed is kept over the trip on the site, because no staff page keeps drafts; the phone app keeps its screen as it was.
- The phone app's API answers the same words with the code `step_up` (403).
- A refused refund on the site now keeps what was typed, as every other staff form does.

## Fixed on the way

The hub answers the five minute session check inside `{ data }`; this site read the answer without opening it, so with the real hub a staff session ended at its first check. Both readers now use one helper (`hubCheck` in `src/server/staff.ts`).

Rollback: the previous image runs on this schema. It leaves browser alerts in the queue and sends the phone ones.
