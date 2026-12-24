# 0082: A card link never stays payable at an old amount

Found in the review of 0080. A part payment recorded by hand, a promo code, a moved run or a campaign that grew changed what an advertiser owes, but a card link opened before still charged the old amount. `app.pay_links_follow` closes an open link when its amount is no longer the balance; pressing Pay makes a new one. Called by `app.quote_reprice` and `app.slot_manual_payment`.

**A card form open at that moment.** The webhook asks `app.payreq_status` first: on a closed link an authorized card is let go and nothing is charged (`src/server/pay-webhook.ts`). When money was taken all the same, `app.payreq_settle` records it and books the slot; before, an expired link left it only in the unlinked list. It also locks the booking before the link, like every other money path.

Tests: `db/tests/51_stale_pay_links.sql`, `tests/unit/pay-webhook.test.ts`. Rollback: none needed, the previous image reads a closed link already.
