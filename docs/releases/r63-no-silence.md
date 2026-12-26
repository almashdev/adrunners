# December 26, 2026: nobody waits without an answer

Built 2026-12-26 (migrations 0156 and 0157, almash REQ-135).

Investor update: A visitor who waits in the live chat is asked where to reach them, and the team is alerted again until somebody answers.

- After 3 minutes with no person, the chat asks for an email address or a phone number and keeps what the visitor types.
- Sales and Admins are alerted again after 1 hour, 4 hours and a day while a chat has no answer.
- An email that names a day is not sent after that day. Automatic texts keep the night quiet.
- A scheduled job that could not send tells the Admins at once, with the reason.
- A signed-in advertiser no longer types their name, business, email and phone again, on the website and in the app.
- An advertiser can be marked so that only a person writes to them. Reminders stop and Sales gets a To do instead.
- The live map of visitors is in the phone app too, and an advertiser's account on a phone has the same places at its foot as the app.
- Every page was measured from 320 to 767 pixels wide, for visitors and every staff role, and corrected where words or figures were cut.
- Change record: `docs/changes/0156_nothing_waits_in_silence.md`.
