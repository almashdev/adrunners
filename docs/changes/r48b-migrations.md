# Change record: R48b (migrations 0035 and 0036)

| Migration | What | Source |
|---|---|---|
| 0035_r48b_every_brand | Email choices (topic by channel, quiet hours, at once or a daily or weekly digest, locked topics), the updated-terms pop-up with its log, data checks on advertisers, fee evidence and the dispute kit with deadline To-dos, lead sources and repeat merge, the social content calendar with an approval queue, the birthday credit, view as an advertiser, account merge, exports and receipt data | Zillions 0053_r48_port and Ajar 0074_every_brand, adapted to advertisers, slot bookings and runs |
| 0036_learn_content | Guide chapters for the new screens | `npm run learn:migration` |

Adapted, not copied: the gate sits in front of the notice emails (`app.notice_gate`, held notices go out in `app.notify_digest_take`), because AdRunners sends advertiser emails from `app.notice` and not from a queue table. The fees are the late-booking fee and the part kept on a cancellation (`app.booking_fee`). The dispute kit reads the slot booking, its signed terms and its artwork.

Not built here, on purpose: tips and staff rewards (they need R3, which does not exist yet: no AdRunners staff member delivers in person), merch kits (no merch), web push (needs the push keys).
