# Short whole texts, and no date that may change (platform REQ-150, 0225)

- **Texts**: a text nobody typed was cut at 600 letters, in the middle of a word or a link. Now it is at most 300 letters, in whole sentences, with its link and the STOP line (`app.text_fit`). When it does not fit, no text goes; the email still does.
- **The reminder for the artwork** named the run date and the due date while we asked the advertiser to move to another run. While that question is open the email and the text name no date. Once it is settled they do again.
- **Late follow-ups**: the To do "follow-ups to leads are late" comes from the site's own minute tick when the agents have been silent for 15 minutes. Before, only the agents' round counted them.

Looked at and fine already: nothing is delivered to an address of the advertiser. The "your run is almost here" email waits for the answer since 0176. The site chat does not give the same answer twice with the next kit tag: no code of this site changes for it.

Test: `db/tests/99_zzzz_emails_leads.sql`, `db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzz_follow_ups.sql`, `tests/unit/r2.test.ts`

Migration: 0225_whole_messages
Guide: none, no screen changed
