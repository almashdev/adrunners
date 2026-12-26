# A typed price is checked before the customer sees it (REQ-112)

Before: Sales could type 50 for 500 on a quote, a booked slot or an extra run. It went out at once.

Now (0152): a price more than 30 percent below the website's own estimate, or below the highest price the slot has had, needs an Admin. The highest price counts from the last time an Admin set it. A slot with no estimate and no price yet has nothing to compare with, so its first quote is not checked. Bundle, code and repeat savings are not counted: they have their own limit. The percent is a setting under Pricing. Role agents send the website's estimate, so nothing changes for them.

Test: `db/tests/99_zzzz_price_guard.sql`.
