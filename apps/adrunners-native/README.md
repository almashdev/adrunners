# AdRunners native app (Expo, React Native)

The store app for iOS and Android, bundle and package id `ca.adrunners.app`, one app for advertisers and for team members (one app, not two near-identical ones: Apple guideline 4.3). Real native screens, not a web wrapper. They talk to the site's mobile API, `/api/m/v1` (contract: `src/features/mobile/contract.ts`, handler `src/server/mobile.ts`, sessions `app.mobile_session` in migration 0033).

| Native part | Where |
|---|---|
| Your slots (status, run date, what needs doing next), one slot | `src/screens/Bookings.tsx`, `Booking.tsx` |
| Updates (quotes, payments, proofs, run news), newest first | `src/screens/Updates.tsx` |
| Phone alerts on and off (the server side is migration 0054 and `src/server/push.ts`; steps in `docs/apps/publish.md`), Face ID or fingerprint unlock, help, privacy, terms, delete my account, staff portal sign-in, sign out | `src/screens/Settings.tsx`, `src/push.ts`, `src/session.ts` |
| Universal links and app links for `adrunners.ca` (emails and texts open the right screen) | `App.tsx`, `app.json` |
| Token in the Keychain or Keystore only, this device only, 90 days, five phones per account | `src/session.ts`, migration 0033 |
| Design kit: AdRunners tokens, press squash, busy and success states, skeletons, staggered rows, reduced motion respected, 44 pt targets, inputs at 16 | `src/theme.ts`, `src/ui.tsx` |

Paying a quote, uploading artwork and approving a proof open the booking's own secure page on adrunners.ca, so card entry and file checks are identical everywhere.

Not in version 1: per-type notification choices in the app (they are on the site), taking photos in the app (the camera permission is left out until it is used), distributor screens (the distributor portal ships in release R3).

## Build

CI type-checks the app on every run (`native` job: `npm ci`, `tsc --noEmit`, the API client tests). To build for the stores: `npm install` here, `npx expo prebuild`, `eas build --profile production`. EAS needs the Expo account and the store keys: `docs/handoff/OWNER_STEPS.md`. Replace `assets/icon.png`, `icon-foreground.png` and `splash.png` with the final 1024 pixel artwork before the first store build (the files in the repo are the site's 512 pixel icon).
