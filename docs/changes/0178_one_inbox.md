# 0178: one inbox (REQ-150)

**Why.** Chats, texts, leads and emails to the desk were on four pages, and an email from a customer was on none.

**What.** The kit module `inbox` (0.121.0). The inbox is a view over the tables that hold the messages. New: `inbox_state` (link, assigned to, done, read), `inbound_mail` (emails to the desk, no files), and on `lead_email_sent` the words and the outbox row of an email.

| Conversation | From | Belongs to |
| --- | --- | --- |
| Chat | `chat_conversation`, `chat_message` | the lead made in the chat, else nobody |
| Form | `lead` | the advertiser when they have no account, or when a slot request ties them; else only suggested |
| Text, call | `phone_thread` | the one advertiser with that number |
| Email | `inbound_mail`, `lead_email_sent` | the advertiser when the sender is proven (SPF or DKIM) or staff linked it; else only suggested |

**Who.**
- Admin reads and writes all. Sales does not see a lead of a colleague. Operations reads all and emails advertisers, not leads.
- Finance reads advertisers with a price on a request and writes nothing (the rule of `app.door`). Agents are refused.
- Link, unlink, take and answer are in the audit log as `inbox.*`. Linking sends nothing and can be undone.
- A merge keeps every conversation on the advertiser that stays. A deleted account takes its emails away.

**Doors.** `staff_read:inbox`, `staff_do:inbox`, menu number `/staff/inbox`. Emails arrive at `POST /api/webhooks/mail`, signed with `MAIL_IN_SECRET`: no secret, no email is taken. Emails of nobody are removed each night after 180 days, and what a machine sent after 30 (`inbound_mail_clean`).

**To switch on.** Set `MAIL_IN_SECRET` on the server and point the mail worker for our domain at the address above. Until then the inbox shows chats, forms, texts, calls and the emails staff send.

**Old rows.** Nothing is sent. Emails staff sent before today get their words from the note on the lead.

**Roll back.** The image before this one works on the new schema: it ignores the new tables.

Test: `db/tests/99_zzzz_inbox.sql`, `tests/e2e/inbox.spec.ts`.
