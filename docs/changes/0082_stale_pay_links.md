# 0082: A card link never stays payable at an old amount

Found in the review of 0080. A part payment recorded by hand, a promo code, a moved run or a campaign that grew changed what an advertiser owes, but a card link opened before still charged the old amount. `app.pay_links_follow` closes an open link when its amount is no longer the balance; pressing Pay makes a new one. Called by `app.quote_reprice` and `app.slot_manual_payment`.

Tests: `db/tests/51_stale_pay_links.sql`. Rollback: none needed, the previous image reads a closed link already.
