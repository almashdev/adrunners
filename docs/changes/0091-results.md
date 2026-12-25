# 0091: What a door hanger did

`app.my_results` gives the advertiser scans, visitors, enquiries, call taps, a count for each day, cost per scan and per enquiry (what was paid with HST, less refunds) and, when they type in new jobs and an average job, the return. "Book the next run" opens the request form with the same details (`app.request_again`).

**Two emails** after delivery, on day 7 and day 21 (`app.results_job`, daily). Each goes once. None goes when the code led nowhere, when the advertiser switched the topic off, or when it would be more than a week late.

**Staff** get `/staff/results`: each paid slot of the last 12 months, the pages to check, and the best areas and industries by scans per 1,000 doors, once `results_min_bookings` delivered slots can be compared.

`app.artwork_add` also takes the private request link, so a design made in the hanger designer goes in by the same function and rules as any artwork file.

Settings: `results_email_on`, `results_email_first_days`, `results_email_second_days`, `results_min_bookings`. Tests: `db/tests/87_scan_tracking.sql`, `db/tests/88_landing_pages.sql`. Rollback: safe.
