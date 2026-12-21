# Change record: REQ-111 cookie jar game (kit 0.45.1, no migration)

- The discount game cycles through a thirteenth game, "Guess the cookies" (kit `games/Jar`, three guesses, every guess wins). AdRunners draws the prize on the server when the code is claimed, so no database change is needed: `jar` joins the list in `src/features/games/GamePopup.tsx`.
- Test: tests/unit/jar-game.test.ts.

## For visitors
- A new game, "Guess the cookies", joins the discount game. Every guess still wins a discount on your first run.
