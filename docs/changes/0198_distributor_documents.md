# 0198: the documents of a distributor (REQ-150)

**Why.** Insurance, a work permit form or a signed form of a distributor had no place. They came by email, and nobody was told when one ended.

**What.**

- `app.distributor_doc_kind`: the list of documents we ask for, kept by Operations. Seeded with Insurance, Work permit form and Signed form. No number of a document is asked for or kept.
- `app.distributor_doc`: one row for each file: waiting, approved, returned or replaced. A new file takes the place of one that waits or came back. An approved one stays until the new one is approved.
- The distributor sends it from their private page (`/my-statement/<link>#documents`) or the app. The link, the kind and the day are checked before a byte is read, the type comes from the bytes, a picture is drawn again, and the key is made on the server. 15 MB, 20 a day, 30 tries an hour.
- Operations or an Admin approve it or send it back with the reason. The distributor gets an email and a phone alert.
- `app.job_distributor_docs`, daily at 8:20: a reminder to the distributor (`document_remind_days`, 30), then a To do for Operations (`document_ops_days`, 7) when no new one came. Each once for a document.
- Files are private. `app.distributor_doc_file` decides who may open one and writes a line in `app.distributor_doc_open`.

**Who.** Operations and Admins. Finance and Sales do not see the documents.

**Emails.** New: `distributor_document_approved`, `distributor_document_returned`, `distributor_document_ending`.

**Alerts.** New rule `distributor_document` (Admins and Operations).

**Old rows.** None. Nobody is asked for a document by this change.

**Tests.** `db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzz_distributor_documents.sql`, `tests/unit/supply.test.ts`, `tests/e2e/supply.spec.ts`.

**Undo.** A new migration that restores `app.distributor_portal` and `app.door`. The tables can stay.
