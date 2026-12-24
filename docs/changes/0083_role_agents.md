# 0083: One agent for every staff role

REQ-050. Admin, Sales, Operations and Finance each get an agent: a staff account of that role with its own short list of tools (`docs/agents/agents.json`), the rules every agent follows (`docs/agents/rules.md`) and one brief (`docs/agents/<role>.md`). Distributors, referral partners, advertisers and investors have their own pages and no agent. Every agent starts off; nothing changes for staff until an Admin switches one on.

**What waits for an agent** (`app._agent_work`). People who waited over 10 minutes and under 14 days: live chats, texts and missed calls go to Operations when the person has a paid slot on its way, else to Sales; slot requests and enquiries go to Sales. To dos: a missing artwork file (Sales) and a fee without proof (Finance). One daily check a role, after 08:00, only when there is something in it. Test contacts are left out.

**What the staff door did not offer** (`app._agent_own`): reading one lead or one run, a search with a short list, one email to an advertiser or a lead (at most one in 20 hours, kept as a note), and a quote at the price the site estimated. Every write still goes through the door or the function its page calls.

**An agent is not a person.** No alert, digest, terms email, staff list, academy report or hub staff row for its account. In a chat or a text it signs as "The team", and a person can always take over a chat it answered. A handed-back item opens a To do for its role with what the agent found.

**The runner** calls `POST /api/agent` with the agent's own key. The site queues the email an answer asked for and takes the address out before it replies (`src/server/agents.ts`).

To change a tool, a rule or a brief: edit `docs/agents`, run `node node_modules/@almash/kit/bin/agents-sql.mjs`, and put its output in a new migration. `npm run check:agents` fails while they differ.

Tests: `db/tests/74_role_agents.sql`, `tests/unit/agents.test.ts`, `tests/e2e/staff.spec.ts`. Rollback: switch the agents off on the Agents page; the previous image does not read the new tables.
