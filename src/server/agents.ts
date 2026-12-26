import 'server-only';
import type { AgentOverview } from '@almash/kit/agents';
import { SCHEMA_HEADER, SCHEMA_MARKER } from '@/lib/schema-marker';
import { Refusal, rpc } from './db';
import { sendMail } from './mail';

// REQ-050: the agents of the staff roles. The database holds the rules (0084); this carries the call of the site page, the native
// app and the runner's address (/api/agent), and queues the email an agent's answer asked for.
export const agentHeaders = { [SCHEMA_HEADER]: SCHEMA_MARKER };

export const agentsOverview = (staffId: string) => rpc<AgentOverview>('agent_overview', { p_staff: staffId });

const DONE: Record<string, string> = { ask: 'Asked. The answer appears on this page.', cancel: 'Cancelled.', retry: 'It runs again.', undo: 'Put back.', note: 'Saved.' };
/** One action of the Agents page, as the signed-in person. The database checks the role; a refusal comes back in its own words. */
export async function agentsAct(who: { id: string; aal: string }, d: { action: string; p: Record<string, unknown> } | null): Promise<{ ok: boolean; message: string }> {
  if (!d) return { ok: false, message: 'That could not be read.' };
  if (who.aal !== 'aal2') return { ok: false, message: 'Sign in again with both steps, then try once more.' };
  try {
    await rpc('agent_desk_do', { p_staff: who.id, p_action: d.action, p: d.p });
    return { ok: true, message: d.action === 'switch' ? (d.p.on ? 'Switched on.' : 'Switched off.') : DONE[d.action] ?? 'Saved.' };
  } catch (e) { return { ok: false, message: e instanceof Refusal ? e.message : 'Not saved. Try again.' }; }
}

type Answer = { ok: boolean; result?: unknown; would_answer?: unknown; [k: string]: unknown };
const bare = (v: unknown): { rest: unknown; mail: unknown } => {
  if (!v || typeof v !== 'object' || Array.isArray(v) || !('mail' in v)) return { rest: v, mail: null };
  const { mail, ...rest } = v as Record<string, unknown>;
  return { rest, mail };
};
/** One step of the runner. An email address never goes back to the agent, and an email that did not queue is said plainly. */
export async function agentStep(keyHash: string, op: string, args: Record<string, unknown>): Promise<Answer> {
  const out = await rpc<Answer>('agent_op', { p_key_hash: keyHash, p_op: op, p_args: args });
  if (op !== 'call') return out;
  if (out.would_answer !== undefined) return { ...out, would_answer: bare(out.would_answer).rest };
  const { rest, mail } = bare(out.result);
  if (!mail) return out;
  return await sendMail(mail) ? { ...out, result: rest } : { ...out, result: { ...(rest as object), email_sent: false, warning: 'The email did not go out. Hand back and say so.' } };
}

/** The email of a fixed text ("we have your message") an agent's customer gets when a person has to answer. */
export const heldMail = (m: { answer: Record<string, unknown> }): Promise<boolean> => sendMail(m.answer.mail);
