# Change record: security audit (migration 0037)

| Migration | What | Source |
|---|---|---|
| 0037_security_audit | One email reader (`app.email_norm`) with a guard on the address columns; payment events claimed, applied, then marked done or released; `pg_temp` last on every security definer function and no temporary tables for PUBLIC; the hub views run as the caller; a password change ends every phone session | `docs/security/audit-2026-11.md` findings 2, 3, 4, 7, 9. The payment event claim is ported from the CleanGuys audit (its 0054), called directly instead of through a door |
