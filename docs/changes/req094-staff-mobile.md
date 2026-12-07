# Change record: REQ-094 staff sign-in in the native app (migration 0070)

| Migration | What | Source |
|---|---|---|
| 0070_staff_mobile | `app.staff_sso_code` (one-time codes: SHA-256 only, 60 seconds, used once, PKCE S256 challenge) and `app.staff_mobile_session` (staff tokens: SHA-256 only, 12 hours, at most five phones, ended at sign-out, when the staff row is off or the hub session is revoked; keeps aal, sfa and mv for the hub check and money step-up). Functions `staff_sso_code_create`, `staff_mobile_exchange`, `staff_mobile_auth`, `staff_mobile_checked`, `staff_mobile_end`; sign-in, refusals and sign-out go to the audit log. | New: the hub offers browser sign-in only, so the app uses the system browser and PKCE (RFC 7636 and RFC 8252). Shape from 0033_mobile_app. |

Site changes: `/sso/start?app=1&challenge=...` sets a short marker cookie tied to the flow state; `/sso/callback` then makes a one-time code and sends the browser to `adrunners://staff-sso?code=...` instead of setting the cookie session. All hub checks are unchanged. The staff menu moved to `src/features/staff/nav.ts`, the sign-in refusal words to `src/features/staff/sso-words.ts`, and the staff writes to `src/server/staff-act.ts`, each shared by the site and the app.

Not verified: the flow against the real hub (only the kit's checks and the database tests ran), and the app on a device.
