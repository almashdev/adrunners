import { agentRoute } from '@almash/kit/agents';
import { askedIn, siteAnswer } from '@almash/kit/chat';
import { agentHeaders, agentStep, heldMail } from '@/server/agents';
import { adrunnersChat } from '@/server/chat';
import { siteAi } from '@/server/site-ai';

// REQ-050: the one address of the agents' runner, behind each agent's own key (kit agents/route.ts, app.agent_op in 0084).
export const dynamic = 'force-dynamic';
export const POST = agentRoute(agentStep, agentHeaders, heldMail,
  // before an agent starts: the site's own code, then its AI, answer a form, an email or a message when the facts hold the answer (REQ-142)
  async ({ record }) => { const text = askedIn(record); return text ? siteAnswer(await adrunnersChat(), siteAi(), { text }) : null; });
