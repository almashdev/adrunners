# January 2, 2027: one look for every staff page, every button pressed

Built 2027-01-02 (no migration, almash REQ-150).

Investor update: The staff app has one clear look on phones, tablets and folding phones, and every button of the new pages was pressed and checked.

- Every staff page of the app opens under the dark head of Overview: name, state and the numbers that matter. Lists, one booking, one lead, runs, accounting, invoices, gift cards, outreach and settings follow it.
- Buttons that belong together stand in a card with a title, for example "How did the call go?" and "Move the lead to".
- On a phone the back arrow of a conversation returns to the inbox list.
- Amounts fit their tiles on a small phone. With larger text the tiles stand two in a row, so words stay whole.
- An open folding phone fills both columns, and a card stays on its side.
- An on/off button answers every press. The guard against a double press dropped a second press within half a second, also when the button already asked for the opposite. The button now waits that half second with "Saving", so no press is lost and a double press counts once (`src/features/staff/Act.tsx`, for every staff form).
- Website: an amount on an invoice stays on one line on a phone, and a booked call shows the phone number the way people write it.
- Route and run photos in the app stand two in a row on a phone and three on a tablet, so nine photos are checked at a glance.
