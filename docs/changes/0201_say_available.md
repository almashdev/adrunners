# 0201: say available (REQ-150)

**Why.** "A free date" reads as a date that costs nothing.

**What.** A day, a slot, a run, an industry or an area is "available" on every page, app screen, guide, email and staff list. "Free" stays where something costs nothing: a free quote, sending a request. The refusal of a full run now says "Available close to it" with the dates. The setting of the waitlist says "a place that opens".

**Stays true.** `scripts/check-text.sh` reads the source, the app, the guides, the releases and new migrations, and stops on "free" next to a day, a slot or a run.

**Old rows.** One setting label. **Undo.** A new migration with the old words.
