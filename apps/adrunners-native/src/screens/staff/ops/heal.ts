// Pure view logic for /staff/self-healing, ported from @almash/kit/heal (healSections, crawlerVerdict) and its page, which the app cannot import
// (it pulls the server code). heal.test... in ops.test.ts compares these with the kit.
export interface HealIncident {
  id: string; number: number; title: string; detail: string | null; status: 'open' | 'healing' | 'healed' | 'escalated'; money: boolean; last_seen: string; attempts: number;
  healed_by: string | null; escalation_reason: string | null; resolution_note: string | null;
  tried: Array<{ at: string; action: string; playbook: string | null; result: string; verified: boolean | null }>;
}
export interface HealStatus {
  counts: { open: number; escalated: number; healed_7d: number; healed_by_playbook_7d: number; attempts_7d: number };
  incidents: HealIncident[];
  playbooks: Array<{ id: string; title: string; action_label: string; enabled: boolean; successes: number; failures: number; disabled_reason: string | null }>;
  actions: Array<{ key: string; label: string }>;
  server: { reported_at: string | null; web_tag: string | null; web_health: string | null; disk_pct: number | null; cert_days: number | null };
  crawlers?: { day: Array<{ engine: 'google' | 'bing'; hits: number; e5xx: number; slow: number; avg_ms: number }>; days: Array<{ day: string; hits: number; e5xx: number }>; failing: Array<{ path: string; status: number; count: number; last: string }> };
  note: string;
}
/** What needs a person first, then what is being fixed, then the last week's fixes. */
export function healSections(s: Pick<HealStatus, 'incidents'>): { needs: HealIncident[]; fixing: HealIncident[]; fixed: HealIncident[] } {
  return { needs: s.incidents.filter((i) => i.status === 'escalated'), fixing: s.incidents.filter((i) => i.status === 'open' || i.status === 'healing'), fixed: s.incidents.filter((i) => i.status === 'healed') };
}
/** "Nothing tried yet." or one line for each fix tried. */
export function healLines(i: Pick<HealIncident, 'tried'>, when: (iso: string) => string = (x) => x): string[] {
  if (!i.tried.length) return ['Nothing tried yet.'];
  return i.tried.map((t) => `${when(t.at)}: ${t.playbook ?? t.action} (${t.verified ? 'cleared' : t.verified === false ? 'did not clear' : t.result})`);
}
/** One line for the crawler card (copy of crawlerVerdict in @almash/kit/heal). */
export function crawlerVerdict(c: { day: Array<{ hits: number; e5xx: number; slow: number }> }): string {
  const hits = c.day.reduce((n, d) => n + d.hits, 0);
  if (hits === 0) return 'No crawler visit reached the server in the last 24 hours.';
  const bad = c.day.reduce((n, d) => n + d.e5xx, 0);
  const slow = c.day.reduce((n, d) => n + d.slow, 0);
  if (bad === 0 && slow === 0) return `${hits} crawler visits in the last 24 hours, no server error, none slow.`;
  return `${hits} crawler visits in the last 24 hours: ${bad} server error${bad === 1 ? '' : 's'}, ${slow} slow answer${slow === 1 ? '' : 's'} (5 seconds or more).`;
}
