# A refusal says what to correct (REQ-135)

**Fault.** About 135 sentences our own database functions write for people never reached them: "That email already belongs to an investor.",
"Draw your signature to continue.", "The payee has no verified Canadian bank account." came out as "Something went wrong on our side".
`src/server/db.ts` showed only the codes P0001, 42501 and 42883.

**Fix.** An error with code 22023, 23505, P0002, 40001 or 54000 is a refusal when its `routine` is `exec_stmt_raise`: only our own functions
raise that way. An error of Postgres itself still never shows its words. `tests/unit/db-refusal.test.ts`, `tests/e2e/refusals.spec.ts`.

**Also.** Kit 0.99.9: the same refusal twice in a row keeps what was typed, a save does not load the page anew, $0.00 in the trial balance.
In the phone app the live chat goes to the newest message when the keyboard comes, and the printer picks the ready date from a calendar.

No migration.
