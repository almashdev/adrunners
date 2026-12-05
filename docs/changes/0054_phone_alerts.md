# 0054 Phone alerts

REQ-068. `app.push_outbox`, a trigger on `app.notice` that queues one alert per active phone of the advertiser (honouring the phone channel in Email choices), `push_test`, `push_due`, `push_result`. The tick sends through Firebase (`FCM_SERVICE_ACCOUNT`); without it in production the queue waits. Test: `db/tests/38_phone_alerts.sql`.
