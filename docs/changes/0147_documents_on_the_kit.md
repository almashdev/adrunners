# 0147: Documents to sign on the kit part (almash REQ-112)

Needs kit 0.93.0 (`sign-docs`, `sql/sign-docs.sql.tmpl`). Tests: `db/tests/99_documents_to_sign.sql`, `tests/unit/documents.test.ts`,
`tests/e2e/documents.spec.ts`. The rules, the PDFs and the evidence have their own tests in the kit.

- **Why:** 0111 was the first of these tools. Every business has it now, from one part in the kit. This site had its own copy of the code, which is gone.
- **New:** up to 10 signers on one PDF, a new document from an earlier one, a reason and an email when a document somebody signed is withdrawn, a daily limit of emails for each staff member (`sign_doc_daily_emails`, 60; an Admin has no limit).
- **The move:** each document of 0111 keeps its id, number, places, links (until the day they were given), answers, signature, signing time and signed PDF. The migration counts them and stops when one is missing. `app.signature` and `app.document` are not touched, so the first record stays as it was signed. The new evidence chain starts with those signatures in the order they were given.
- **When it stops:** a drawn signature whose PDF is still being made (seconds, the minute tick). Run the release again a minute later.
- **An advertiser's papers:** a signed copy shows in their account, their download and their staff page, for the roles that may see the document (`app.sign_doc_papers`). The page that checks a signed PDF knows it too.
- **Emails:** `document_withdrawn` is new. The outbox empties the text of a document email once it is sent, because its link opens the document.
- **Who:** Sales work with advertisers, Operations with distributors and print partners, an Admin with everybody. Finance has no access. Anybody else is named by hand.
- **Phone app:** the list, each signer with a reminder, withdraw and the signed PDF. Upload and places stay on the site.
- **No own web address yet:** nothing is sent and no link is copied, as before.

Rollback: the previous image does not know the new tables, so its page Documents to sign and its signer page fail until this image is back. Everything else runs: `app.sign_doc_job` stays for one release and answers nothing, because that image asks it for every signed copy.
Migration 0148 brings the guide content.
