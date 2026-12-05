# 0052 Live chat

REQ-068. Kit chat module (0.4.2, from CarmaCars 0060, 0370, 2814): tables `app.chat_conversation` and `app.chat_message`, the visitor and staff functions, the auto-close job. A waiting chat raises the `chat_waiting` alert (Admin and Sales) through `app.alert_raise`. The web app calls the chat functions as `service_role`, so they are on the pinned list in `db/tests/02_security.sql`. Test: `db/tests/37_chat.sql`.
