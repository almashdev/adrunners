# 0157 Only a person writes to them (REQ-135)

Sales and Operations can mark an advertiser, on their page on the website and in the app. From then on no reminder, digest, greeting, promotion
or automatic text goes to them, no agent writes to them, and no phone alert repeats a reminder. In place of a reminder about a quote, artwork or a
balance, Sales gets a To do to write themselves. What answers something the advertiser did still goes: a sign-in link, a receipt,
a quote, a proof, the photos of a finished run. So does what a colleague sends: a document to sign and its reminder. A quote or a proof is never
held for a digest, messages that wait when the mark is set stop too, and a merge of two advertisers keeps the mark.

The rule stands where a message is queued (`notification_outbox_person`, `text_outbox_person`), so no sender can pass it.

The captions of the content calendar now open with the words people search for (door hanger printing, flyer delivery, the area).

Test: `db/tests/99_zz_only_a_person.sql`.
