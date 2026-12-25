# AdRunners app: publish steps

The app is `apps/adrunners-native` (Expo, React Native), bundle and package id `ca.adrunners.app`. It is fully native (no web pages inside it) and holds every part of the website: the public pages, the advertiser's account, the partner, distributor and investor pages and the staff portal for all four roles. It reads and writes through the site's mobile API (`/api/m/v1`). CI type-checks it on every run (`native` job). Phone alerts leave the server from the minute tick (`src/server/push.ts`, migration 0054).

## What Claude has built

- The app for phones and tablets, its tests, the mobile API, sessions (0033) and phone alert registration.
- Phone alerts (0054): every in-app notice for an advertiser is also a phone alert on each phone that turned alerts on, unless the advertiser turned phones off for that topic in Email choices. The words are the notice title only. Turning alerts on sends a test alert.
- Universal links and app links: `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json` answer 404 until the two values below are set, then serve the file for the pages the app opens.
- The manual EAS build workflow `.github/workflows/apps.yml`.
- The store pack in `apps/adrunners-native/store`: listing words, privacy answers, review notes, icons and captioned screenshots for iPhone 6.9, iPhone Duo (outer and inner screen), iPad 13, Android phone and Android tablet. The words are also in `docs/apps/store-listing.md`.
- The app icon, Android icon, alert icon and splash, drawn from the brand mark (`public/icon.svg`).

## What the owner does (accounts and keys)

Everything here is under Almash Inc., never another brand's account. Claude never types a password, a key or a code; paste secrets yourself.

1. **D-U-N-S number** for Almash Inc. (free, about 5 business days). Skip if it exists for another Almash app.
2. **Apple Developer Program**, organisation, 99 USD a year. Then App Store Connect: make the app record `AdRunners`, bundle id `ca.adrunners.app`. Tell Claude the 10 character Team ID.
3. **Google Play Console**, organisation, 25 USD once. Make the app `AdRunners`, package `ca.adrunners.app`. After the first signed build, copy the app signing SHA-256 fingerprint (Play Console, Setup, App signing).
4. **Expo account** (free) for EAS builds: create it, make an access token (expo.dev, Account settings, Access tokens), and add it as the GitHub secret `EXPO_TOKEN` on `almashdev/adrunners`.
5. **Firebase**: sign in once at console.firebase.google.com, make the project `adrunners` with the Android app `ca.adrunners.app` and the iPhone app `ca.adrunners.app`. Upload the Apple push key (Apple Developer, Keys, Apple Push Notifications) to Firebase, Project settings, Cloud Messaging. Download `google-services.json` and `GoogleService-Info.plist` and the service account JSON (Project settings, Service accounts, Generate new private key).
6. **Server env** (the Almash server's env file for adrunners; paste these yourself): `FCM_SERVICE_ACCOUNT` (the service account JSON on one line), `APPLE_TEAM_ID` (step 2), `ANDROID_CERT_SHA256` (step 3, comma separated if there are several). The next deploy picks them up.
7. **Live area map on Android:** a Google Maps SDK for Android key, restricted to the app, as the GitHub secret `GOOGLE_MAPS_ANDROID_KEY` (the build reads it into the app config; iPhone uses Apple Maps and needs nothing).
8. **Links open the app:** with `APPLE_TEAM_ID` and `ANDROID_CERT_SHA256` set, every public page address opens in the app, and the browser sign-ins return to it by the links `https://<domain>/app/staff-callback` (staff) and `https://<domain>/app/account-callback` (Sign in with Almash), no custom scheme. `/sso`, `/account/almash`, `/api` and the files stay in the browser.
9. **The widget** is a second part of the iPhone app, `ca.adrunners.app.ExpoWidgetsTarget`. EAS makes its App ID and profile on the first signed build; the person signed in to Apple only accepts it. No app group is needed: the two share a keychain group.
10. **GitHub secrets** for the build: the two Firebase files as `GOOGLE_SERVICES_JSON` and `GOOGLE_SERVICE_INFO_PLIST` (base64 of each file).
11. **Store keys for submitting** (each store makes the key; paste them yourself as GitHub secrets, base64 of the file): App Store Connect, Users and Access, Integrations, App Store Connect API, make a key with the App Manager role: `APP_STORE_CONNECT_API_KEY` (the .p8 file), `ASC_KEY_ID`, `ASC_ISSUER_ID`. Google Play Console, Setup, API access: make a service account with the Release manager role: `PLAY_SERVICE_ACCOUNT_JSON`.

## Build and submit (Claude, once the steps above are done)

1. Run the workflow `apps` (Actions, Run workflow, platform `all`). It runs `eas build --profile production` on Expo's machines, so no Mac is needed.
2. Check the store pack: `node node_modules/@almash/kit/bin/native-store-check.mjs`. The screenshots are drawn from the app's own screens in a browser with sample data. Compare them with the first test build and take a screen again on the device where it looks different.
3. App Store Connect, after the app record exists: put its number (App Information, Apple ID) in `apps/adrunners-native/brand.json` as `appleId`, and in `eas.json` as `ascAppId`. The "Update AdRunners" screen then opens the right store page and the submit step finds the app. For every later build, raise `buildNumber`, `versionCode` and `extra.build` in `app.json` by one, all three together: the stores refuse a number twice.
4. Fill App Privacy (Apple) and Data safety (Google) from `store/privacy.json`. Fill the review notes from `store/review_notes.txt`.
5. **Demo account for the review (owner):** in the app or on the site, create an account with an address you own, send a slot request with it, and send it a quote and a proof from the staff portal, so the reviewer sees each state. Put its email and password only in the stores' sign-in fields, never in the repo.
6. Run the workflow again with Submit ticked: it sends the build to App Store Connect (TestFlight) and the Google Play internal track. Moving it to review and production release stays a click in each console.
7. On a real phone and a real tablet, check: sign in, open a slot, send artwork from the camera, open the payment sheet, turn alerts on (the test alert arrives), tap a link from an email (it opens the app), staff sign-in and return, the area map, delete a test account from Settings.

## Versions and iPhone Duo

- Expo 58, React Native 0.88, Node 22.13 or newer. Builds need **Xcode 27.1**: an older one shows the app in a smaller window on an open iPhone Duo. `eas.json` asks Expo for its newest build machine; read the Xcode version at the top of the build log before you submit.
- Firebase links as dynamic frameworks (`expo-build-properties` in `app.json`). `.npmrc` keeps `legacy-peer-deps=true`: Expo and Firebase name different peer versions.
- The app has no fixed sizes. Width decides: one column, two columns, or a list with its record beside it (`src/layout.tsx`). Folding keeps the screen, the place on the page, typed words and open sheets.
- Look at every screen without a Mac: `node scripts/look/build.mjs`, `node scripts/look/serve.mjs` beside a running site, then `scripts/look/walk.mjs` (what it needs is at the top of the file). It draws the app in a browser with stand-ins for the native parts, so it does not replace the checks below.
- Before the first submission, on the iPhone Duo Simulator or a real one, with the app closed, open wide, open tall, half open and beside another app: open a slot, type in a form and fold, open a sheet and fold, pull to refresh, tap an alert and an email link (app closed and app open), send a photo, open the payment sheet. Do the same on an iPhone and an iPad 13.

## On the website only

- **Lens replays:** a recorded visit is a web page, so staff watch it on the website. The numbers and stuck clicks are in the app.
- **Connecting Google Search Console:** a sign-in on Google's own page that an Admin starts on the website. The figures then show in the app.
- **Pictures with a problem report:** the app sends the words; the website also sends a picture of the page.

Store privacy forms: the app collects photos and precise location from distributors only (the start of a route and each route photo, while the app is open), tied to their name, used to prove a delivery, never for ads or tracking. Say so in Apple's App Privacy answers and Google's Data safety form. The camera and location questions both come from the phone the first time a distributor starts a route.

## Apple Wallet pass (owner steps)

A paid slot shows "Add to Apple Wallet" on its request page. The pass is signed with a certificate only AdRunners' Apple Developer account can issue, so the button stays hidden until these steps are done. Full steps: almash docs/almash-port/wallet-pass-owner-steps.md.

1. In the Apple Developer account, Identifiers: add a Pass Type ID (for example `pass.ca.adrunners.slot`) and create its certificate.
2. Export the certificate and key as PEM (key as PKCS#8), and download Apple's WWDR intermediate certificate as PEM.
3. Put five values in the server env file (the owner pastes them): `WALLET_PASS_CERT`, `WALLET_PASS_KEY`, `WALLET_WWDR_CERT`, `WALLET_PASS_TYPE_ID`, `WALLET_TEAM_ID`. Redeploy.
