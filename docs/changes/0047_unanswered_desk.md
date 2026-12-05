# 0047 Unanswered desk (REQ-068)

From CarmaCars 1061 (Unanswered). New door read `staff_read:unanswered` (Admin, Sales, Operations; Finance is refused): every lead with no contact yet, every text with no reply and every missed call not called back (last 3 days), longest wait first, late ones marked. Late limits: `lead_unassigned_minutes` (leads) and the new setting `unanswered_late_minutes` (30, texts and calls). Page `/staff/unanswered`, menu entry next to Leads. Tests: `db/tests/34_unanswered.sql`, `src/features/unanswered/model.test.ts`.
