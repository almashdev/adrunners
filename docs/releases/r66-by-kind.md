# January 1, 2027: pick a kind, we pick the run

Built 2027-01-01 (migration 0178, platform REQ-148).

Investor update: An advertiser can pick door hangers, flyers or delivery only, and the site picks the run with the lowest price.

- The request form and the pricing page start with the kinds, each with its lowest price. A kind opens the form with the area, the date and the smallest number of doors filled in, at that same price. The app does the same.
- When the advertiser's industry is taken on that run, the next available run is picked.
- The request says that the next date at the same price is fine.
- With no open run anywhere, every kind says so and cannot be pressed.
- Change record: `docs/changes/0178-by-kind.md`.
