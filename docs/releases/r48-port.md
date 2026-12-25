# R48 port: ledger, run-time keys, native app, design rules, sturdier sign-in

Investor update: A phone app for advertisers, and books that post every payment by themselves.

Built 2026-11-20 on branch `almash-rebuild`, from the reference platform Release 48 upgrades that apply to AdRunners. Schema marker 0034. Change record: `docs/changes/r48-port.md`. Not deployed.

## For advertisers
- **A native app** for iPhone and Android: your slots with their status and what needs doing next, updates, alerts and a Face ID or fingerprint unlock. Paying a quote, uploading artwork and approving a proof open your secure request page.
- **Faster pages.** Every page shows its shape at once while it loads instead of a blank screen.
- **Smoother buttons and motion.** Buttons press, load and confirm; the logo draws itself on the home page; **Pause animations** in the footer stops all motion.
- **Sign-in is safer.** Look-alike letters in an email address no longer create a second account, and sign-in tries are counted per address.

## For staff
- **Accounting** (Finance and Admin): the trial balance, profit and loss, balance sheet, general ledger, GST/HST return and payouts owed, with manual entries, month close and CSV and PDF downloads. A monthly statement email arrives on the 1st.
- Inputs are 16 pixels so phones do not zoom, and every staff page shows a skeleton while it loads.

## Behind the scenes
- The books are the shared `packages/ledger`, rendered with Toronto time for every entry date.
- Public keys (the bot check and the card form) are read when a request arrives, never at build time, so a key set on the server works at once.
- A check (`npm run check:design`) fails on `100vh`, linear easing, solid hex borders, inputs under 16 px, hover outside `(hover: hover)` and motion over 300 ms.
