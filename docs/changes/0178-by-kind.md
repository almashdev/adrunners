# 0178: pick a kind, we pick the run

- The kinds are the slot types (from the database) and "Delivery only". `src/features/request/pick.ts` picks the open run in the area with the lowest delivery rate, the soonest date first. Printing costs the same in every area.
- The price on a kind is the estimate for the smallest run (`qty_min`), and the form opens with that number of doors, so both show one sum.
- `/request?pick=<kind>` opens the form. The run is read fresh, so a full run is never picked. The app picks with the same rule (`pickRun` in `screens/results/model.ts`); `tests/unit/request-pick.test.ts` holds the two together.
- Nothing is booked and nothing is held: it is the same free request.
- Migration 0178 holds the guides only. Kit 0.118.0.

REQ-148. Requested by the owner.
