# What was sent comes into view (REQ-112, REQ-133)

**Fault.** On a phone the contact form is taller than the screen. After Send a short "Message Received" took its place, the page got shorter
and the visitor was left at the foot of the page, not knowing whether it went.

**Fix.** `SentNotice` in `src/features/site/forms.tsx` brings the answer into view and moves a screen reader to it. Used by the contact form, the
short form on a place page, the referral sign-up, the account sign-up and the designer. `tests/e2e/public.spec.ts` checks it on a phone and
on a computer.
