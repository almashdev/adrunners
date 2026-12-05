# 0051 Email through SES only, and the kit re-vendor (REQ-068)

`packages/kit` is now almash `adac05a` (kit 0.4.2; see `packages/kit/VENDORED_FROM`). Kit 0.3.0 sends every email category through Amazon SES, so `src/server/outbox.ts` no longer builds a Resend sender and the marketing-not-SES check on `app.notification_outbox` is dropped. New in the vendored copy and used by later changes: chat (0.4.0), search (0.4.1), fx (0.4.2).
