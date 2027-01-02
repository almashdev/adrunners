# 0202: what staff ask an agent to send goes out, and no agent writes first at night (REQ-150)

**Why.** A seller who asked an agent to write to a lead of their own was told "That lead was not found, or it is a colleague's". What a person asked was also stopped by rules that are for what an agent starts by itself: one email a day, four to a lead, three in 30 days. And 0182 held only follow-ups to leads in the evening: a reminder about a quote, a proof or missing artwork could leave at any hour.

**What.**

- **Asked by a person.** `app._agent_asked_for(owner)`: the person who asked may have the agent work on their own lead, chat or request, and an Admin on everybody's. The counts of emails do not hold back what they ask.
- **The evening.** `app._agent_day()` is 9:00 to 20:00 in Toronto. `app._agent_writes_first(...)` names the work that writes to somebody who did not write to us: follow-ups to leads, reminders about a request or a proof, and missing artwork. Outside the day it is not listed, a run that began before is told to send nothing, and it is made again in the morning. An answer to somebody who wrote goes at any hour, and so does what a person asked.
- **Corrections.** When an agent texts a lead and a colleague then texts the same number, the agent learns from it, as it did already for email and chat.

**Stays.** Nobody who asked for no more emails gets one, whoever asks. People only a person may write to, closed accounts, prices and money words are checked as before.

**Who.** Sales, Operations and Admins. No page changes.

**Old rows.** Nothing is sent for them.

**Tests.** `db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_agents_asked.sql`.

**Undo.** A new migration that restores the patched functions of 0084, 0182 and 0183.
