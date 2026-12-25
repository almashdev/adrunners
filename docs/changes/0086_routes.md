# 0086: Routes, photo and place proof

Operations splits a run into routes and offers each to a distributor. The distributor works from a private link, sends photos as they go and finishes with a door count. Finishing records the `distributor_drop`; a second person confirms it, so payouts and the books are unchanged.

**Links.** A route email carries its own key (`app.distributor_key`, hash only, 45 days, a setting), so a later email never closes the page of someone who is out on a route. "Email a new private link" closes every earlier key. The statement page accepts both.

**One hook.** `app.distributor_drop_act` calls `app.route_drop_changed`: a confirmed drop approves its route, a void drop sends the route back, wherever staff did it.

**Privacy.** Places live only in `app.route_photo`; the file is re-encoded without them. `app.delivery_proof` rounds places to about 100 m and answers with a picture scaled 0 to 100, never a coordinate. Photos are shown to the advertiser only when staff pick them. `distributor_rate_per_1000_cents` is now public: the calculator on /deliver reads it.

Tests: `db/tests/83_routes.sql`. Rollback: the previous image does not read the new tables; the drops a route made are ordinary drops.

**Two people.** Who gave out a route, or changed how many doors it has after it was offered (`planned_by`), cannot also confirm it for pay.
