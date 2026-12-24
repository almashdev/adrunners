# 0080: Repeat advertisers save (REQ-056)

New here (no reference row): the client rewards of the other builds, shaped for ad slots.

**Rule.** Paid slots in the last 12 months (cancelled ones left out) set a saving on every new quote: 3 slots 5 percent, 6 slots 8 percent. Admin changes the steps or switches it off in Settings, Pricing (`reward_on`, `reward_tiers`). `app.quote_reprice` takes it off after the bundle saving, inside `discount_cap_bp`. The larger of the saving and a promo code counts, never both. A code the saving beats stays unused, is not counted and does not stop paying. The saving is fixed when the quote is sent, so paying another slot or changing a setting never moves a price already sent.

**Where.** The advertiser: request page, account, receipt PDF, bundles page, website and native app. Staff (Admin, Sales, Operations, Finance): the slot booking and the advertiser page, website and native app; the dispute kit.

**Fixed on the way.** "Send a new quote" filled in the price after discounts, so sending it again took the discounts off twice. It now fills in the full price.

Tests: `db/tests/50_repeat_rewards.sql`. Rollback: set `reward_on` to false; the columns are added only, so the previous image keeps working.
