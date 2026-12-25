# 0107: To dos that close by themselves, "I sent an e-Transfer", a confirmation text, no late texts (REQ-003)

Migration `db/migrations/0107_money_todos_texts.sql`. Tests: `db/tests/99_money_todos_texts.sql`, `tests/unit/transfer.test.ts`.

**To dos.** Each closes the moment its reason ends.

- `balance_overdue`: paid, cancelled, refunded, or a new pay-by date.
- `paid_not_booked`: booked, refunded or cancelled. A paid slot moved to a run that can take it is booked there at once.
- `game_lead` and `lead_reply`: the lead moved on, or a person called or texted that number. An automatic text closes nothing.
- Also fixed: `cancel_refund` (nothing left to send back), `proof_changes` and `landing_check` (cancelled), `run_late` (skipped run), `dispute` (each on its own), `payout_bank` (newer details), `tip_staff` (nothing owed), `ledger_failed` (posted after all), a payout sent but not recorded (it also opened again on every tick), a self-healing fix switched on again, a message answered, last month's AI spend.
- Closed already before this change: artwork_missing, call_back, change_ask, closed_link_paid, distributor_drop, distributor_payout, fee_evidence, plan_doubt, plan_refund, print_cost, referral_payout, referral_signup, refund_by_hand, run_due, slot_request_reply, supplier_bill, tip_waits, card refused, crash, bug, self-healing, payout approval and social ones.
- A person's decision, so they stay: manual ones, `agent_handback`, `refund_bounced` and payout notices that say "mark this done".

**"I sent an e-Transfer".** On the payment page, on the site and in the app, only while card payments are off (the only place that shows the e-Transfer steps). Table `etransfer_report`: one waiting report per slot or tip. It never counts as paid. Finance gets a To do, an alert and a line on Reconciliation, and either confirms (the by-hand payment path, with that person's limit), says not found (email and text `advertiser_etransfer_not_found`) or closes it with a note. A bank line with the same amount can be matched to it; one that also names the slot or the bank's reference is matched on paste. An agent cannot confirm one. The quote does not expire and no balance is chased while Finance looks.

**Confirmation text.** Every new enquiry with a phone number gets one transactional text a day per number. STOP is kept, and between 21:00 and 08:00 it waits for the morning. Setting `lead_text_on`.

**No late texts.** `text_outbox.due_at` and the status `dropped`. An automatic text past `text_stale_minutes` (120) is dropped with the reason. A typed one fails and its writer gets an alert. When a due text waited 10 minutes and nothing went out, Admins get the urgent alert `texts_failing` and a To do that closes with the next text sent. The alert rule `text_failed` was missing, so a failed text told nobody: it is there now.

Nothing here sends money. Rollback: the previous image runs on this schema. Switch the text off with `lead_text_on`.
