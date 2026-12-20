# 0074: The content calendar runs on the kit (almash REQ-008, REQ-078)

**Why.** Owner rule (Dec 6): "Don't rebuild a feature everywhere it has to be used." The monthly social plan was built separately in each brand. It now lives once in `@almash/kit` (kit 0.43.1, `sql/social-plan.sql.tmpl` and `@almash/kit/social`), and AdRunners only configures it.

**What.** The kit template is copied unchanged into 0074. AdRunners sets its five hooks: `app.social_config` (the `social` setting of 0035: on or off, plan day, channels; Sales, `/staff/social`), `app.social_compose` (the six pillars of 0035 over the live areas, same words and links), `app.social_actor`, `app.social_who` and `app.social_after` (the `social_plan` alert of 0035, live updates). Every row of `app.social_post` is copied to `app.social_plan_post` with its id, state, decision and note; the migration stops if one is missing. A post set aside keeps its reason (`note`, a column AdRunners adds).

**Changed.** The kit writes one count of posts a month per channel. It is the average of the weekly counts over a month (9 with the seeded counts), or `per_channel` in the `social` setting when an Admin sets it. TikTok posts are video. Each post gets a format and a time.

**Hub.** `app.internal_approvals` reads `app.social_approvals()`. Decisions go through `staff_do social_act` as before, with the decline reason.

**Staff.** `/staff/social` and the app's Content calendar screen use the kit's page, words and actions, and still show why a post was rejected: save, write again, approve, approve all, set aside (with a reason), mark as posted with its link. "Write next month's plan" stays.

**Backward compatible.** The door names `social` and `social_act`, `app.social_plan_make` and the tick's `app.social_job` keep their names and shape, so the 0073 image works against this schema. **Drop in the next release:** table `app.social_post`.

Tests: `db/tests/24_r48b.sql` (social calendar, with the kit actions) and `db/tests/27_hub_bridge.sql`. Schema marker 0074.
