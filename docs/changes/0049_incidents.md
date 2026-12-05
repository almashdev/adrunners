# 0049 Incidents (REQ-068)

New table `app.incident` (admin-only RLS). Door: `staff_read:incidents` (every role), `staff_do:incident_add` (Admin, Sales, Operations; Finance reads only), `staff_do:incident_resolve` (Admin, Operations). A new incident raises the alert `incident_new` for Admin and Operations. Page `/staff/incidents`, linked to the request by its number. Tests: `db/tests/36_incidents.sql`.
