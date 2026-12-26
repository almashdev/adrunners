# The next step stands first (REQ-112)

**Fault.** On a phone the "Getting started" card of a distributor stood below Details, Drops and Payouts, so staff scrolled past empty boxes
to see what the distributor has to do next.

**Fix.** The card is the first one on `/staff/distributors/<id>`, on a phone and on a computer. It goes away when the distributor has started,
as before. `tests/e2e/suppliers.spec.ts` checks the order.
