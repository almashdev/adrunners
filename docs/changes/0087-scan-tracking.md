# 0087: Counted QR codes

Every slot booking gets a seven-character code by itself (`app.scan_link`). `/q/<code>` counts the scan and sends the person on with a 302 to the advertiser's own address or their campaign page.

**What is kept.** Counts per booking, day, kind and rough device (`app.result_day`). To count a person once a day, `app.result_seen` holds a hash of the day, the address and the browser with the server's secret; it is emptied after two days. No address, cookie or device id is stored. Robots, link previews and repeat bursts are not counted.

**No open redirect.** The address belongs to the booking, never to the link. `app.link_problem` takes https only: a real host name, no sign-in part, no port, no raw number address, not this site and not a host on `scan_blocked_hosts`. It runs on save and again on every scan, so a newly blocked host stops at once. Changes are logged with the address before and after, and staff see the log on the booking.

Settings: `scan_on`, `scan_blocked_hosts`. Code: `src/server/results.ts`, `src/app/q/[code]`, `src/server/qr-file.ts` (SVG, PNG, PDF). Tests: `db/tests/87_scan_tracking.sql`, `tests/unit/results.test.ts`, `tests/e2e/results.spec.ts`. Rollback: the previous image does not read these tables; printed codes answer 404 until the new image is back, so do not roll back once pieces with codes are out.
