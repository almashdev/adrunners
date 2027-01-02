// REQ-050: the shapes and words of the Agents page (site twin: @almash/kit/agents model.ts, which this app's kit version does not have).
export interface AgentRole {
  role: string; label: string; enabled: boolean; has_key: boolean; preview_only: boolean; note: string | null; tools: number; waiting: number | null;
  academy: { sections: number; passed: number; trained: boolean }; done_7d: number; handed_back_7d: number; failed_7d: number;
  /** What the staff calls this agent, and its desks: its own work first, then the roles whose work it took over (0196). */ name?: string | null; desks?: AgentRole[];
}
export interface AgentItem {
  id: string; number: string; role: string; source: 'inbox' | 'todo' | 'routine' | 'staff'; title: string; status: 'queued' | 'running' | 'done' | 'handed_back' | 'failed' | 'cancelled';
  outcome: string | null; created_at: string; finished_at: string | null; asked_by: string | null; calls: Array<{ tool: string; state: string }> | null;
}
/** What an agent changed, worded by the server. */
export interface AgentChange { id: string; meta: string; what: string; label: string | null; lines: string[]; undo: boolean; end: string | null }
/** One answer our people give advertisers. `waits`: it differs from `instead_of`, and an Admin picks. `asks`: may the website say it too. */
export interface KnownLine { id: string; topic: string; ask: string; answer: string; website: boolean; status: 'active' | 'waits' | 'off'; instead_of?: string | null; asks?: boolean }
export interface AgentOverview { admin: boolean; roles: AgentRole[]; items: AgentItem[]; changes?: AgentChange[]; knowledge?: { rows: KnownLine[] } | null }
export type AgentAsk = { action: 'ask'; role: string; title: string; detail: string } | { action: 'cancel' | 'retry' | 'undo' | 'know_on' | 'know_off'; id: string } | { action: 'know_add'; topic: string; ask: string; answer: string; website: boolean } | { action: 'switch'; role: string; on: boolean } | { action: 'note'; role: string; note: string };

export const STATUS_WORDS: Record<AgentItem['status'], string> = { queued: 'Waiting', running: 'Working', done: 'Done', handed_back: 'Needs a person', failed: 'Failed', cancelled: 'Cancelled' };
export const SOURCE_WORDS: Record<AgentItem['source'], string> = { inbox: 'Someone waited for an answer', todo: 'Open To do', routine: 'Daily check', staff: 'Asked by staff' };

/** The desks of an agent: itself when it has one. */
export const desksOf = (r: AgentRole): AgentRole[] => (r.desks?.length ? r.desks : [r]);
/** Who did it: "Gordon", or "Gordon, Admin desk" when it was the work of a desk. */
export function agentName(roles: AgentRole[], role: string): string {
  const r = roles.find((x) => desksOf(x).some((d) => d.role === role)), desk = r && desksOf(r).find((d) => d.role === role);
  return !r || !desk ? role : !r.name ? desk.label : desk.role === r.role ? r.name : `${r.name}, ${desk.label} desk`;
}

/** One line on where an agent stands: the first thing that is missing, in the order an Admin fixes it. */
export function agentState(r: Pick<AgentRole, 'enabled' | 'has_key' | 'academy'>): string {
  if (!r.has_key) return 'Off: its key is not made yet';
  if (!r.academy.trained) return r.enabled ? 'Paused: it must pass its academy again' : `Off: ${r.academy.passed} of ${r.academy.sections} academy sections passed`;
  return r.enabled ? 'On' : 'Off: ready to switch on';
}
