# Outage runbook

1. Open `https://adrunners.ca/api/health`. `ok: false` with check `database`: the database is down or unreachable. Check `schema`: the site and the database are at different migrations (`schema` is the site, `db_schema` the database).
2. Site older than the database: deploy the current main. Database older than the site: run `almash migrate adrunners`.
3. A bad release: run the CI workflow by hand with action `rollback`. Migrations are backward compatible with the previous image, so the old image runs against the new schema.
4. Email not sending: Staff > Settings shows the sender. The outbox holds unsent mail (status `queued`) and retries after 1, 5 and 30 minutes, then 6 hours. Check the tick timer: `systemctl status adrunners-tick.timer`.
5. Staff cannot sign in: the Almash hub is the sign-in service. Sessions keep working for 30 minutes without it.
