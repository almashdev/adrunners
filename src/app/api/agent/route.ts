import { agentRoute } from '@almash/kit/agents';
import { agentHeaders, agentStep, heldMail } from '@/server/agents';

// REQ-050: the one address of the agents' runner, behind each agent's own key (kit agents/route.ts, app.agent_op in 0084).
export const dynamic = 'force-dynamic';
export const POST = agentRoute(agentStep, agentHeaders, heldMail);
