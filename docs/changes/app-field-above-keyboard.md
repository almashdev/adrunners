# The field somebody types in stands clear of the keyboard (REQ-120)

On the iPhone Duo opened wide, the last box of the slot request ("Anything we should know") was wholly under the keyboard while it was typed in
(picture run 51908974614, `open-wide-typing-request`). iOS moves a scrolled page itself, but it did not move this one far enough, and on
Settings a field stood with its edge on the keyboard.

`useKeepPlace` in `apps/adrunners-native/src/layout.tsx`, which every scrolled page uses, now looks where the field stands once the keyboard is
up and moves the page the rest of the way (`liftFor`, with a unit test). The Simulator run reports a covered field as an error, so nobody has
to find it in a picture (`scripts/sim-check.ts`).

A pop-up from the foot of the screen (`Sheet` in `src/ui.tsx`) kept its height while the keyboard was up, so the title and Close of a tall one
went under the clock. It now shrinks to the room between the clock and the keyboard, and its content scrolls.

No migration.
