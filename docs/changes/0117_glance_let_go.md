# 0117: a phone whose sign-in is over is let go (almash REQ-120)

Migration `db/migrations/0117_glance_let_go.sql`. Test: `db/tests/99_glance.sql`.

A phone keeps the session (advertiser) or the private link (distributor) it was set up with, as a hash. When that ends, by a sign-out, everywhere at once, by its age, or with the account, the phone belongs to nobody: the next minute tick takes its running card off the Lock Screen, and then the phone is forgotten. A sign-out on one phone leaves the person's other phones alone. Staff phones have no card.

In the app, a start from an alert behind the Lock Screen could stay blank when the app came to the front at that moment (`App.tsx`). It now looks once more after it starts to listen.

Rollback: the previous image runs on this schema. It does not send the session, so an advertiser's phone gets no card until the next image.
