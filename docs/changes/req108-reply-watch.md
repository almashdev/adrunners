# Change record: REQ-108 reply watch (kit 0.37.0, migrations 0067 and 0068)

| Migration | What | Source |
|---|---|---|
| 0067_reply_watch | `app.reply_channel`, `app.reply_event` and the functions `app.reply_in`, `app.reply_out`, `app.reply_watch`, `app.reply_channel_matrix`, trigger function `app.reply_watch_row`. One channel: Live chat, with a trigger on `app.chat_message`. A visitor message with no staff reply in 10 minutes (window in `app.reply_channel`) opens one To do. The AI reply counts as a reply; a system row is not a message. | kit 0.37.0 |
| 0068_learn_content | Admin guide section Reply channels | `npm run learn:migration` |

Code: job `reply_watch` every minute (`src/server/tick.ts`), Admin page `/staff/reply-channels`, app route `GET /staff/ops/reply-channels` and screen `StaffReplyChannels`. Texts arrive on the shared line in the hub, not in this database.
