# 0181: every email is answered like a form (platform REQ-142)

- Before: an email to a desk waited in the inbox until a person opened it.
- Now each email a person wrote is a new lead that names what is theirs, answered in the usual order: code, the website's AI, an agent, a person. Newsletters, automatic answers and pitches are set aside. The answer goes only to the address that wrote.
- The inbox shows such an email once, in the conversation it belongs to: the page of the advertiser, a chat, or the older lead it answers. An email of a lead that a seller has is not shown to the other sellers.
- An answer in the inbox closes the lead's To do without an error, and "forget this person" also blanks the emails that became leads.
- A new lead waits one minute for an agent, not ten.

Test: `db/tests/99_zzzzzzzzzzzzzzzzzzzzzzz_emails_answered.sql`, `db/tests/99_zzzz_inbox.sql`.
