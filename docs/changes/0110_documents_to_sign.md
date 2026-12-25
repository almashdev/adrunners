# 0110: Documents to sign (REQ-008, almash REQ-046)

Migration `db/migrations/0110_documents_to_sign.sql`. Tests: `db/tests/99_documents_to_sign.sql`, `tests/unit/documents.test.ts`, `tests/e2e/documents.spec.ts`. Ported from the reference platform's company documents and its field finder; signing, evidence and the certificate are the kit's `esign`.

- Staff page **Documents to sign** (`/staff/documents`): upload a PDF (15 MB and 60 pages at most, read from its bytes), the tool finds the form fields and the lines to fill in, staff check, move, size or add places, fill in what is ours, and send. Admin sees all. Sales work with advertisers, Operations with distributors and print partners, and both may send to a name and email. Finance has no access.
- Table `app.sign_doc`: one PDF for one signer. Each sending is one kit sign request whose text holds the SHA-256 of the exact PDF the signer reads. What the signer fills in is hashed into their consent words, so the evidence chain covers it.
- The signer's page `/sign/<token>` is private, noindex and rate limited. Only hashes of links are stored. A link works for the days in the setting **Days a link to sign a document works** (14), stops at once on a withdrawal, and gives the signed copy for 60 days after signing.
- The signed PDF is the PDF as sent, with the answers, the signature and the certificate page. It is made right after signing, or by the minute tick. Signed documents and signed files (all kinds, the advertising terms too) cannot be changed or deleted: a trigger refuses it.
- Reminder at most once a day. A To do opens for the desk only when staff wrote what must happen once it is signed.
- Emails: `document_to_sign`, `document_reminder`, `document_signed`, `staff_document_signed`.
- An advertiser's account deletion withdraws what they have not signed. Merging two advertisers moves their documents.
- pdf.js (`pdfjs-dist`, a development package) is copied to `public/vendor/pdfjs` before each build and loaded only on these pages. No bundle carries it.
- Phone app: the list, each document's state, reminder, withdraw and the signed PDF. Upload and placing stay on the site.

Not changed: money rules, approvals and the advertising terms flow.

Rollback: the previous image runs on this schema; links already sent answer 404 until the new image is back.
