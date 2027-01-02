# AdRunners native app (Expo, React Native)

The store app for iOS and Android, bundle and package id `ca.adrunners.app`, one app for advertisers and for team members (one app, not two near-identical ones: Apple guideline 4.3). Real native screens, not a web wrapper. They talk to the site's mobile API, `/api/m/v1` (contract: `src/features/mobile/contract.ts`, handler `src/server/mobile.ts`, sessions `app.mobile_session` in migration 0033).

| Native part | Where |
|---|---|
| The website's pages (home, areas, pricing, guides, blog and the rest), drawn natively from the view documents of `/api/m/v1/v/<path>` | `src/view/`, `src/screens/PageScreen.tsx`, `src/custom.tsx` (forms) |
| Request, pay, proof, artwork (camera, photos, files), account, sign-in, reviews, email choices | `src/screens/account/`, `src/screens/{Bookings,Updates,Settings,Details,Choices}.tsx` |
| Distributor statement, referral partner page, investor portal | `src/screens/partner/` |
| Staff portals: Admin, Sales, Operations, Finance | `src/screens/staff/` |
| Tab bar when narrow, side bar when wide, portal switcher | `src/Shell.tsx`, `src/portals.tsx` |
| Sizes for phones, iPhone Duo, tablets and Split View | `src/layout.tsx`, rules in `src/layout-logic.ts` |
| A list with its record beside it | `src/screens/Split.tsx`, `src/routing.ts` (`isList`) |
| Phone alerts, only after a yes, opened on their page | `src/push.ts`, `src/alerts.ts` |
| Links into the app (`brand.json` linkPrefixes) | `App.tsx`, `src/routing.ts`, `app.config.js` |
| Slow and offline network, session ended, version gate, crash screen | `src/net.ts`, `src/Offline.tsx`, `src/gate.ts`, `@almash/kit/native-app/problem` |
| Tokens in the Keychain or Keystore only, this device only | `src/session.ts`, `src/screens/staff/session.ts` |

A card is typed into the payment provider's own native sheet, so the app never sees its number.

## Design system: how to use it

Every screen takes its parts from `src/ui.tsx` (and `src/pick.tsx` for choices and dates). No own buttons, inputs or colours; space and type sizes come from `src/theme.ts`.

- **Page:** `<Screen onRefresh={load} foot={mainAction}>` gives the readable width, notch and home bar, keyboard and pull to refresh. Start with `<Header eyebrow title lead side />`. A long list goes in `CardList` (see `Bookings.tsx`), or for staff in `StaffList`.
- **Folding:** a phone can fold on any screen, so a width may change numbers and styles, never the tree: no `key={columns}`, no other component for wide windows. `Columns`, `Tiles`, `Panes` and `useKeepPlace` do this for you. Never read `Dimensions` when a file loads, and never ask for the device or its orientation.
- **A list with records:** a staff route `/staff/x` with `/staff/x/[id]` gets its record beside it by itself; a screen that keeps its own choice uses `<Panes>` (see `StaffChat.tsx`).
- **Tablets and an open iPhone Duo:** wrap cards in `<Columns>`: two columns where the screen's own part is 720 points or more, one on a phone. A card goes to the shorter column and stays on its side afterwards. Headings and sentences between cards keep the whole width by themselves (`whole()` in `src/layout.tsx` adds a part of yours). `<Grid min={150}>` for equal tiles, `<Pair>` for two or three buttons beside each other (more stand two in a row), `useWide()` for the numbers.
- **Content:** `Card`, `Group` with `Row` (icon, title, detail, badge, chevron) for anything that opens, `KV` for label and value, `Stat` for one number, `Fold` for what can stay closed, `Badge`, `Note`, `Photo`.
- **Actions:** one `Button` of kind `primary` per screen; `quiet`, `ghost` and `danger` for the rest; `icon="..."` takes a name from `src/icons-data.ts` (lucide, no emoji). `Pressy` makes anything else tappable.
- **Choices:** `Choice` (pills up to six, else a sheet with search), `Picks` and `Segmented` for the views of one screen, `SwitchRow`, `DateField`, `SearchField`, `Field` (a password gets show and hide).
- **States:** `Skeleton cards|rows|lines` while loading, `Empty` with an action, `Failed` with try again, `Note kind="warn"` over what loaded last. Call `useBack(load)` (`src/Offline.tsx`) to load again when the network returns.
- **Staff pages:** `OpsPage`, `Panel`, `Facts`, `Line`, `Rows`, `ActButton`, `ActForm` in `src/screens/staff/ops/parts.tsx`; `Page` and `useRead` in `src/screens/staff/sales/shared.tsx`. Both already give columns, refresh and states, and open under the dark head of Overview: `TodayHead record` with the name, one line, `HeadBadges` for the state and up to six tiles for what counts (`head` of `OpsPage`). Buttons that belong together stand in a card with a title.

- Short forms (sign-in, one question): `<Screen narrow>`, so a tablet shows a readable column. A long form that turns into a thank-you: wrap the thank-you in `<BackInSight>`, or the person is left below it.
- The logo is `<Wordmark />` (the website's own shapes, `src/logo.ts`). Icons, the alert icon and the splash are drawn from `public/icon.svg`; replace all of them together.
- Store pack: `store/` (words, `privacy.json`, `review_notes.txt`, `screenshots/`). `app.json` `ios.privacyManifests` repeats the privacy answers: change both.
Not in version 1: per-type notification choices in the app (they are on the site), location in the background (the app reads the place of a route photo only while it is open).

## Build

CI type-checks the app on every run (`native` job: `npm ci`, `tsc --noEmit`, the API client tests). To build for the stores: `npm install` here, `npx expo prebuild`, `eas build --profile production`. EAS needs the Expo account and the store keys: `docs/handoff/OWNER_STEPS.md`.
