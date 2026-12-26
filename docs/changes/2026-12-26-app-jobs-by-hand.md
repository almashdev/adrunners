# Whole jobs done by hand in the app (REQ-135)

A slot was taken from the request to the confirmed route in the app: request, quote, artwork, proof, print order, printer, route, photos. What was in the way:

- A saved staff form kept its words, with the button ready: the same drop or note could be recorded twice. A box without a saved value is empty again after the save; a saved value is never blanked. The form also shows values another person saved meanwhile (kit `useSavedFields`).
- "Check your proof" sent the advertiser to their account to look for the file, and back again to answer. The files now stand beside Approve for the person signed in; anyone else signs in and comes straight back. The link alone still opens no file. In the account the files stood under "Download it above"; they are above now.
- A distributor whose photo was refused read a cut-off line in a small tile and a count that said it was waiting. The reason is one plain line now, and Finish says what it still needs.
- The printer typed the ready date by hand as year-month-day in the app. It is a date picker now.
- A refused artwork file had its reason squeezed beside two buttons.
- The badge "Missing" on a request says "No artwork yet". "1 pieces", "1 routes", "1 drops" and "a.m.." are gone, and a print line no longer says its number twice.

- A new print order starts with the delivery address of the last one, when Settings has none (migration 0154).

Needs kit 0.99.10 or later and an app build. Test: `apps/adrunners-native/src/screens/staff/staff.test.ts`.

## For Admin
- A form in the app is empty again after it is saved.

## For Operations
- Record a drop, add a route or a printer in the app: the form is empty again after it is saved.
- A print order shows each slot number once.

## For Sales
- A request without artwork says "No artwork yet".
