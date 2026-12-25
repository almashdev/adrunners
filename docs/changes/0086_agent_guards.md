# 0086: Stricter rules for the agents

REQ-050. The agents of the staff roles are still off. Before an Admin switches one on, each rule they follow now also holds in the database.

**The engine** (the kit's guards release): an answer to a customer goes to that customer only, any other item reaches three people at most, a message links only to our own site, private keys never reach an agent, and a change needs the record read first. Three parts are our own: the call names its item for our hooks (`app.agent_item`), the email of an answer keeps its private link for the site to queue, and a later seed keeps the site address.

| Rule | Where it holds |
|---|---|
| The site writes every price | `quote_send` sends only an unchanged estimate of the site that fits the area, the doors and one drop, at most as old as a quote is valid, with no earlier quote. `app._agent_prices` refuses an amount that is not on the booking, and a percentage that is not a setting |
| Nobody who opted out is followed up | `app._agent_email_ok` and the text part of `app._agent_door`. Only a person who waits for our answer gets one |
| An answer opens that person's records only | `app._agent_theirs`. In a chat or a text a booking shows its state, no money, contact details or notes. Lists of other people are closed |
| To dos | Only Sales closes one, of its own four kinds, that no colleague has, once our records show the answer. The tool is gone for the other roles |
| Runs, slots, drops | Only when a colleague asks. Every slot ready, a day that fits, one step a request; a slot follows its run; a drop needs its run and never passes the doors ordered. The drop is in the name of the colleague who gave the count, so somebody else confirms it |
| Bank lines | One line, one record, dates within a week |
| Proof of a fee | An agent's note no longer lets a fee through: only signed terms with a quote or a request, or a person's note, do. The note is checked as a message, because the dispute file prints it |
| Leads, chats, problems | Lost or spam only, never with a quote or a slot; a colleague's chat stays theirs; a complaint, damage or a safety problem is closed only when a colleague asks |

Staff see no change, except that a fee with only an agent's note stays open.

Tests: `db/tests/74_role_agents.sql`. Rollback: none needed, the previous image reads the same functions and the two new columns have defaults.
