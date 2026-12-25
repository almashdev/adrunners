# 0130: who is on the site now, and how long a chat waits for an agent (almash REQ-112, REQ-050)

- `app.live_map_now()` (kit `live-map-now`): open visits only, one per person, with the id of the pin the whole map gives. `app.live_map` answers it for `part: now`, with the same checks of the person.
- `app.agent_setting.chat_wait_minutes` (2) and `taken_chat_wait_minutes` (10). The list of work is made once a minute.
- `app._agent_chat_turn(chat)`: null when an agent may answer, else why not: a person typed in the last 2 minutes, or has the chat and answered or still has time. The list and `chat_reply` both use it. After the wait, the agent takes the chat; a person can take it back.
- An answer refused for giving something away tells the agent to leave that sentence out and answer the rest (kit 0.74.1).
- Every other kind of work still waits 10 minutes. Agents are off.

Tests: `db/tests/74_role_agents.sql`, `db/tests/98_live_map.sql`.
