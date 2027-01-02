# 0208 The saving steps the site shows are the ones a quote gives

almash REQ-150.

- A quote never takes off more than the cap in Settings (30 percent now). The public pages listed the bundle and repeat steps as typed, so a step above the cap would have promised more than the order gives.
- `app.saving_steps(key)` reads a list of steps once: held at the cap, lowest first, a step that adds nothing or is typed wrong left out. `app.quote_reprice`, `app.reward_steps` and `app.site_data` all use it. What is charged stays the same.
- Pages that follow: bundles, pricing, the search pages with saving steps, the request form, the questions, and the app.
- Test: `db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_saving_steps.sql` walks every step the site lists against a real quote.
