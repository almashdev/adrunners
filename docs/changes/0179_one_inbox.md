# 0179: one inbox (REQ-150)

**Why.** Chats, texts, leads and emails to the desk were on four pages, and an email from a customer was on none.

**What.** The kit module `inbox` (0.121.0). The inbox is a view over the tables that hold the messages. New: `inbox_state` (link, assigned to, done, read), `inbound_mail` (emails to the desk, no files), and on `lead_email_sent` the words and the outbox row of an email.

| Conversation | From | Belongs to |
| --- | --- | --- |
| Chat | `chat_conversation`, `chat_message` | the lead made in the chat, else nobody |
| Form | `lead` | the advertiser this form made, or for whom staff made a request from it; else only suggested |
| Text, call | `phone_thread` | the one advertiser who set or changed that number signed in (`advertiser.phone_sure`); else only suggested |
| Email | `inbound_mail`, `lead_email_sent` | an answer: the conversation our email was in. Else the advertiser when the sender is proven (SPF or DKIM) or staff linked it; else only suggested |

**Who.**
- Admin reads and writes all. Sales does not see a lead of a colleague, nor an email from the address of that lead. Operations reads all and emails advertisers, not leads.
- Finance reads advertisers with a price on a request and writes nothing (the rule of `app.door`). Agents are refused.
- Link, unlink, take and answer are in the audit log as `inbox.*`. Linking sends nothing and can be undone.
- A merge keeps every conversation on the advertiser that stays. What was linked to a lead stays with the lead. A deleted account takes its emails away, also those linked from another address and those to its leads.
- A form on the website never changes a number the customer set signed in.
- An email goes to the address of their newest email. The database refuses when it changed while somebody was writing.
- The To do of an email about a lead holds no words of it, because all of Sales reads it.

**Doors.** `staff_read:inbox`, `staff_do:inbox`, menu number `/staff/inbox` from the small table `inbox_wait`, made again each minute and after each answer. Emails arrive at `POST /api/webhooks/mail`, signed with `MAIL_IN_SECRET`: no secret, no email is taken. Emails of nobody are removed each night after 180 days, and what a machine sent after 30 (`inbound_mail_clean`).

**To switch on.** Set `MAIL_IN_SECRET` on the server and point the mail worker for our domain at the address above. Until then the inbox shows chats, forms, texts, calls and the emails staff send.

**Who waits.** A quote, a text from the moment it is queued and a text typed in the phone app are answers. STOP and an out of office email wait for nobody.

**Phone app.** Not there yet: the app runs on kit 0.108.0, which has no inbox. It answers in Live chat, Texts and calls and Leads.

**Old rows.** Nothing is sent. Conversations older than 7 days do not wait on the first day. Emails staff sent before today get their words from the note on the lead.

**Roll back.** The image before this one works on the new schema: it ignores the new tables.

Test: `db/tests/99_zzzz_inbox.sql`, `tests/e2e/inbox.spec.ts`.
