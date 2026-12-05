# 0055 Referral partners

REQ-068 parity, ported from the CarmaCars referral partner program (0164, 2361, 5014).

- Tables `app.referral_partner`, `app.referral_earning`, `app.referral_payout`; `slot_booking.referral_partner_id`.
- A business signs up on `/partners` (kind `partner_signup` through capture) or staff add it. An Admin approves it and sets the rate (flat per slot or a share of the slot price; settings `referral_flat_cents`, `referral_percent_bp`). The partner gets a private page link (`/my-partner/<token>`, only the sha256 is stored).
- `/r/<code>` sets the `adr_ref` cookie for `referral_cookie_days` and opens the request form with the code. Staff can credit a slot from the slot request page.
- A fee accrues on a credited slot, is earned once the slot is delivered and paid in full, is approved by Finance, and is taken back when the slot is cancelled or refunded (a clawback when already paid).
- Money out is only prepared: `referral_payout_prepare` opens an Admin To-do; an Admin records the payout sent by hand (`referral_payout_paid`) and the partner gets an email.
- Tests: `db/tests/41_referral_partners.sql`.
