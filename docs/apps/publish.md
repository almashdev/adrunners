# AdRunners app: publish steps

The app is `apps/adrunners-native` (Expo, React Native), bundle and package id `ca.adrunners.app`. It signs advertisers in to the site's mobile API (`/api/m/v1`), shows slots and updates, and receives phone alerts. CI type-checks it on every run (`native` job). Phone alerts leave the server from the minute tick (`src/server/push.ts`, migration 0054).

## What Claude has built

- The app, its API client tests, the mobile API, sessions (0033) and phone alert registration.
- Phone alerts (0054): every in-app notice for an advertiser is also a phone alert on each phone that turned alerts on, unless the advertiser turned phones off for that topic in Email choices. The words are the notice title only. Turning alerts on sends a test alert.
- Universal links and app links: `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json` answer 404 until the two values below are set, then serve the file for the pages the app opens.
- The manual EAS build workflow `.github/workflows/apps.yml`.
- Store listing words: `docs/apps/store-listing.md`.

## What the owner does (accounts and keys)

Everything here is under Almash Inc., never another brand's account. Claude never types a password, a key or a code; paste secrets yourself.

1. **D-U-N-S number** for Almash Inc. (free, about 5 business days). Skip if it exists for another Almash app.
2. **Apple Developer Program**, organisation, 99 USD a year. Then App Store Connect: make the app record `AdRunners`, bundle id `ca.adrunners.app`. Tell Claude the 10 character Team ID.
3. **Google Play Console**, organisation, 25 USD once. Make the app `AdRunners`, package `ca.adrunners.app`. After the first signed build, copy the app signing SHA-256 fingerprint (Play Console, Setup, App signing).
4. **Expo account** (free) for EAS builds: create it, make an access token (expo.dev, Account settings, Access tokens), and add it as the GitHub secret `EXPO_TOKEN` on `almashdev/adrunners`.
5. **Firebase**: sign in once at console.firebase.google.com, make the project `adrunners` with the Android app `ca.adrunners.app` and the iPhone app `ca.adrunners.app`. Upload the Apple push key (Apple Developer, Keys, Apple Push Notifications) to Firebase, Project settings, Cloud Messaging. Download `google-services.json` and `GoogleService-Info.plist` and the service account JSON (Project settings, Service accounts, Generate new private key).
6. **Server env** (the Almash server's env file for adrunners; paste these yourself): `FCM_SERVICE_ACCOUNT` (the service account JSON on one line), `APPLE_TEAM_ID` (step 2), `ANDROID_CERT_SHA256` (step 3, comma separated if there are several). The next deploy picks them up.
7. **Live area map on Android:** a Google Maps SDK for Android key, restricted to the app, as the GitHub secret `GOOGLE_MAPS_ANDROID_KEY` (the build reads it into the app config; iPhone uses Apple Maps and needs nothing).
8. **Links open the app:** with `APPLE_TEAM_ID` and `ANDROID_CERT_SHA256` set, every public page address opens in the app, and the staff sign-in returns to it by the signed link `https://<domain>/app/staff-callback` (no custom scheme). `/sso`, `/api` and the files stay in the browser.
9. **GitHub secrets** for the build: the two Firebase files as `GOOGLE_SERVICES_JSON` and `GOOGLE_SERVICE_INFO_PLIST` (base64 of each file).
8. **Store keys for submitting** (each store makes the key; paste them yourself as GitHub secrets, base64 of the file): App Store Connect, Users and Access, Integrations, App Store Connect API, make a key with the App Manager role: `APP_STORE_CONNECT_API_KEY` (the .p8 file), `ASC_KEY_ID`, `ASC_ISSUER_ID`. Google Play Console, Setup, API access: make a service account with the Release manager role: `PLAY_SERVICE_ACCOUNT_JSON`.

## Build and submit (Claude, once the steps above are done)

1. Replace `apps/adrunners-native/assets/icon.png`, `icon-foreground.png` and `splash.png` with the final 1024 pixel artwork.
2. Run the workflow `apps` (Actions, Run workflow, platform `all`). It runs `eas build --profile production`.
3. Store pack: the listing text, graphics, review notes and the screenshot list are in `apps/adrunners-native/store` (checked by `node node_modules/@almash/kit/bin/native-store-check.mjs`). Screenshots are taken on a phone from the first test build, as the demo account, into `store/screenshots/<device>/` (the list is in `store/screenshots.json`). Run the workflow again with Submit ticked: it sends the build to App Store Connect (TestFlight) and the Google Play internal track. Moving it to review and production release stays a click in each console. Review notes: give the review team a test account (the owner makes it in Admin).
4. After approval, check on a real phone: sign in, open a slot, turn alerts on (the test alert arrives), tap a link from an email (opens the app), delete the account from Settings.

## Not in version 1

Per-topic alert choices inside the app (they are on the site and apply to phones).

Store privacy forms: the app collects photos and precise location from distributors only (the start of a route and each route photo, while the app is open), tied to their name, used to prove a delivery, never for ads or tracking. Say so in Apple's App Privacy answers and Google's Data safety form. The camera and location questions both come from the phone the first time a distributor starts a route.

## Apple Wallet pass (owner steps)

A paid slot shows "Add to Apple Wallet" on its request page. The pass is signed with a certificate only AdRunners' Apple Developer account can issue, so the button stays hidden until these steps are done. Full steps: almash docs/almash-port/wallet-pass-owner-steps.md.

1. In the Apple Developer account, Identifiers: add a Pass Type ID (for example `pass.ca.adrunners.slot`) and create its certificate.
2. Export the certificate and key as PEM (key as PKCS#8), and download Apple's WWDR intermediate certificate as PEM.
3. Put five values in the server env file (the owner pastes them): `WALLET_PASS_CERT`, `WALLET_PASS_KEY`, `WALLET_WWDR_CERT`, `WALLET_PASS_TYPE_ID`, `WALLET_TEAM_ID`. Redeploy.
