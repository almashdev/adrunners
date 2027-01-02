# 0194: the inbox repaired, in the phone app, and slow staff pages (REQ-150)

**Why.** An answer to our second email could open a new conversation, and then no longer belonged to the seller of the lead. Everybody could read mail we set aside, which can hold a sign-in code. The phone app had no inbox. Nobody was told when a staff page opened slowly.

**What.**

- **One conversation.** The lead an email becomes belongs to the conversation the email answers, however often they write back. It has the seller of that conversation. An email from another address stays apart and is suggested. `_inbox_all`, `_inbox_mails`, `_inbox_near` and `_inbox_after` are written again from the kit (0.122.0).
- **A typed number joins nobody.** A lead belongs to another one only when a person merged them. The same typed address or number (`repeat_of`) is a question on Leads (**Repeat of**): before, somebody who typed the number of a customer stood in the conversation of that customer, and the next answer went to them.
- **Answers.** An answer reaches every lead in the conversation, and goes to the address that wrote last. Taking a conversation a colleague had moves its chat, and giving it back lets go of the chat.
- **Take it, Give back and No answer needed do it everywhere.** They now change the lead too, by the rules and in the words of Leads (`app._inbox_lead_do`). No answer needed makes a lead Contacted with no day of contact: it leaves Unanswered, its To do and the work of the agents, and nobody is reminded. A chat is closed and a later question waits again. A text or a missed call leaves Unanswered. Undo brings it back: for that one step only, a lead nobody reached goes back to New. Everywhere else a lead still cannot jump back. Who can read a conversation but not answer it can do none of them (`app._inbox_may`), and Operations takes no lead.
- **A large inbox.** Over 2,000 conversations the list is kept in `app.inbox_row` by the minute job, and a look adds what came in since. Below that it is built for each look, as before. Both ways say the same (a test compares them for every role and tab). When the minute job stands still, the list is built again: slow, never wrong. A change on another page (a lead that was merged) shows within a minute.
- **Mail set aside.** `app._inbox_sees_aside`: Admins only, because sign-in codes and mail of a bank stand there. Operations, Sales and Finance do not find it and cannot open it by its address.
- **A deleted account.** Every lead one of its emails became is emptied too, also when the email came from another address.
- **The phone app.** Inbox for every role, with the same calls as the website (`POST /api/m/v1/staff/inbox`, `src/server/inbox.ts`). The page of an advertiser has the History. Sales has Inbox at the foot where Live chat was; Live chat is under More.
- **The exact one.** A row of Unanswered opens its lead, chat or text thread. `/staff/leads?lead=` goes to that lead on the website and in the app, and the app opens the chat of `/staff/chat?c=`.
- **Slow pages.** The server notes how long a staff page took: its pattern and the time, no person, no number of a record. Kept seven days. Every hour `app.slow_pages_tick` looks at the day before, once. A page is slow when a quarter of its openings took longer than `slow_page_seconds` (4) and it was opened `slow_page_openings` (5) times. One To do for the Admin, never a second one while it is open.
- **Failed jobs.** The list of jobs that decides which failure is kept (0189) is now the full list the kit hands over (kit 0.123.0).

**Who.** Inbox in the app: Sales, Operations, Admins; Finance reads advertisers with a price. Slow pages: Admins.

**Not built.** "This is a customer" on mail set aside: no email comes in here yet. Live chat, Texts and calls and Unanswered stay as pages of their own, as 0179 decided.

**Old rows.** No row of a customer changes and nothing is sent.

**Tests.** `db/tests/99_zzzz_inbox.sql`, `db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzz_slow_pages.sql`, `tests/unit/mobile-staff-sales.test.ts`, `tests/e2e/inbox.spec.ts`, `apps/adrunners-native/src/screens/staff/sales.test.ts`.

**Undo.** A new migration that restores the functions of 0179. The two new tables can stay.
