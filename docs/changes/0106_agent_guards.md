# 0106: Stricter rules for the agents

REQ-050. The agents of the staff roles are still off. Before an Admin switches one on, each rule they follow now also holds in the database.

**The engine** (the kit's second guards release): a change or a message needs the record itself opened in the same item (a list opens nothing), a message states only numbers our records show, in digits, and links only to our own site, and a To do or a daily check stays with one person. One part is our own: the email of an answer keeps its private link for the site to queue, apart from what the agent and the log see.

| Rule | Where it holds |
|---|---|
| What somebody types in a chat or a text proves nothing | `app._agent_theirs`, `app._agent_named`, `app._agent_door`, `app._agent_own`. A chat or a text opens no booking, lead or advertiser and changes none. The chat no longer shows matching bookings, the text no longer shows a person. Every chat waits for Sales |
| An enquiry opens records by its email address only | `app._agent_theirs`. Never by a phone number: anybody can put one on a form. It changes only the record of the item |
| One item, one person | `app._agent_people` says whose details a record shows. The daily check is now one item for each record (`app._agent_daily`), and skips what a person already got back. In such an item the lists are closed, and a run does not name the businesses on it |
| The site writes every price | `quote_send` sends only an unchanged estimate of the site that fits the area, the doors and one drop, at most as old as a quote is valid, with no earlier quote. `app._agent_prices` refuses an amount that is not on the booking, a percentage that is not a setting, and a bare number beside a price word |
| Nobody who opted out is followed up | `app._agent_email_ok` and the text part of `app._agent_door`. Only a person who waits for our answer gets one |
| To dos | Only Sales closes one, of its own four kinds, that no colleague has, once our records show the answer. The tool is gone for the other roles |
| Runs, slots, drops | Only when a colleague asks. Every slot ready, a day that fits, one step a request; a slot follows its run; a drop needs its run and never passes the doors ordered. The drop is in the name of the colleague who gave the count, so somebody else confirms it |
| Bank lines | One line, one record, dates within a week |
| Proof of a fee | An agent's note no longer lets a fee through: only signed terms with a quote or a request, or a person's note, do. The note is checked as a message, because the dispute file prints it |
| Leads, chats, problems | Lost or spam only, never with a quote or a slot; a colleague's chat stays theirs; a complaint, damage or a safety problem is closed only when a colleague asks |

New reads, so a record is opened before it changes: `todo`, `incident`, `review`, `bank_line`, and `run` for Sales. `run_choose` takes `industry`.

Staff see no change, except that a fee with only an agent's note stays open, and a daily check opens one To do for each record instead of one for the whole list.

Tests: `db/tests/74_role_agents.sql`. Rollback: none needed, the previous image reads the same functions and the new columns have defaults.
