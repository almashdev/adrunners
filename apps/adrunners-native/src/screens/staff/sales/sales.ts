// Pure rules for the staff sales screens (REQ-094): words and orders the site's pages use, the guide's HTML, the email choices
// body. Tested in sales.test.ts (node:test), which also fails when a copy drifts from the site.
import type { StaffMe } from '../api.ts';

export const LEAD_KIND: Record<string, string> = { contact: 'Contact form', estimate: 'Estimate', slot_request: 'Slot request', place_lead: 'Search page', unfinished: 'Unfinished form', missed_call: 'Missed call' };
/** Where an incident stands (copy of STAGE in src/app/staff/incidents/page.tsx; tested against it). */
export const INCIDENT_STAGE: Record<string, string> = { new: 'New', looking: 'Looking into it', waiting: 'Waiting for an answer', fixing: 'Putting it right', settled: 'Settled' };
export const INCIDENT_KIND: Record<string, string> = { missed_doors: 'Missed doors', complaint: 'Complaint', damaged: 'Damaged', safety: 'Safety', other: 'Other' };
export const REVIEW_WORD: Record<string, string> = { published: 'Published', private: 'Private (3 stars or less)', hidden: 'Hidden' };
export const UNANSWERED_WHAT: Record<string, string> = { lead: 'Lead', text: 'Text', missed_call: 'Missed call', chat: 'Live chat' };
export const COVERAGE: Record<string, string> = { indexed: 'Indexed', crawled: 'Crawled, not indexed', discovered: 'Found, not crawled', unknown: 'Unknown to Google', other: 'Other' };
export const CHAT_WORD: Record<string, string> = { ai: 'Assistant', waiting: 'Waiting for a person', human: 'With a person', closed: 'Closed' };
/** Visitor signals the site marks as hot (src/app/staff/visitors/page.tsx). */
export const HOT = new Set(['calculator', 'estimate_open', 'form_start', 'run_pick', 'form_sent']);

/** The query string of a site path as a plain object ("/staff/phone?thread=x" gives { thread: 'x' }). */
export function queryOf(path: string): Record<string, string> {
  const q = /\?([^#]*)/.exec(path)?.[1] ?? '';
  const out: Record<string, string> = {};
  for (const part of q.split('&').filter(Boolean)) {
    const [k, ...v] = part.split('=');
    try { out[decodeURIComponent(k!)] = decodeURIComponent(v.join('=').replace(/\+/g, ' ')); } catch { out[k!] = v.join('='); }
  }
  return out;
}

/** True when the role's menu (from the site's NAV, via GET /staff/me) has the page. Admin-only pages are checked by guardPath. */
export const menuHas = (me: Pick<StaffMe, 'nav'>, path: string): boolean => { const p = path.split(/[?#]/)[0]!; return me.nav.some((n) => n.href === p || p.startsWith(`${n.href}/`)); };

// ---- the unanswered desk (src/features/unanswered/model.ts)
export function waitWords(min: number): string {
  const m = Math.max(0, Math.round(min));
  if (m < 60) return `${m} min`;
  if (m < 1440) return `${Math.floor(m / 60)} h ${m % 60} min`;
  return `${Math.floor(m / 1440)} d ${Math.floor((m % 1440) / 60)} h`;
}
const RANK = (k: string) => (k === 'chat' ? 0 : k === 'missed_call' ? 1 : k === 'text' ? 2 : 3);
export function sortUnanswered<T extends { kind: string; waiting_since: string }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => (RANK(a.kind) - RANK(b.kind)) || Date.parse(a.waiting_since) - Date.parse(b.waiting_since));
}
/** One answer to several people (0204), as the site writes it. */
export interface BatchRow { key: string; kind: string; name: string; preview: string | null; since: string; channel: 'email' | 'text' | null; to: string | null; send_id: string | null; first: string | null; skip: string | null }
/** The words one person gets: {name} becomes their first name, or "there" when we do not know it. */
export const batchText = (words: string, first: string | null) => words.replace(/\{name\}/gi, () => first ?? 'there');/** What the unanswered row opens, as the site's link text. */
export const unansweredAction = (kind: string) => (kind === 'lead' ? 'Open' : kind === 'text' || kind === 'chat' ? 'Reply' : 'Call back');
/** The app screen for the site's row address (the site links /staff/leads, /staff/phone?thread=..., /staff/chat). Anything else stays as is. */
export const unansweredPath = (url: string) => url;

// ---- numbers as the SEO page writes them
export const pct = (n: number | null) => (n === null || n === undefined ? '' : `${(n * 100).toFixed(1)}%`);
export const pos = (n: number | null) => (n === null || n === undefined ? '' : Number(n).toFixed(1));
export const num = (n: number) => n.toLocaleString('en-CA');

// ---- the content calendar (its words and buttons: @almash/kit/social/model)
/** "2026-12-01" for the month after `now` (UTC), the button "Write next month's plan" sends it. */
export function nextMonthFirst(now: Date): string {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-01`;
}

// ---- live chat
export const CHAT_FILTERS: Array<[string, string]> = [['open', 'Open'], ['waiting', 'Waiting'], ['mine', 'Mine'], ['closed', 'Closed']];
/** The buttons a chat shows, by its status (kit chat Inbox). */
export const chatButtons = (status: string): Array<[string, string]> => [
  ...(status !== 'human' && status !== 'closed' ? [['take', 'Take this chat'] as [string, string]] : []),
  ...(status === 'human' ? [['release', 'Hand back'] as [string, string]] : []),
  status !== 'closed' ? ['close', 'Close'] : ['reopen', 'Reopen']];
export const CHAT_POLL_MS = 4000;

// ---- email choices (src/features/choices/NotifyChoices.tsx): the body the site's form sends
export interface NotifyView { audience: string; profile: { cadence: 'instant' | 'daily' | 'weekly'; quiet_on: boolean; quiet_from: number; quiet_until: number };
  topics: Array<{ topic: string; label: string; hint: string; locked: boolean; channels: string[]; on: Record<string, boolean> }> }
export const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export const timeOk = (s: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s.trim());
/** Checked boxes are sent as "on" and unchecked ones are left out, as a browser form does; locked topics are never sent. */
export function notifyBody(view: NotifyView, on: Record<string, boolean>, cadence: string, quietOn: boolean, from: string, until: string): Record<string, string> {
  const p: Record<string, string> = { cadence, quiet_from: from.trim(), quiet_until: until.trim() };
  if (quietOn) p.quiet_on = 'on';
  for (const t of view.topics) if (!t.locked) for (const ch of t.channels) if (on[`${t.topic}_${ch}`]) p[`t_${t.topic}_${ch}`] = 'on';
  return p;
}
export const notifyStart = (view: NotifyView): Record<string, boolean> => {
  const o: Record<string, boolean> = {};
  for (const t of view.topics) for (const ch of t.channels) o[`${t.topic}_${ch}`] = t.locked || t.on[ch] !== false;
  return o;
};

// ---- the guide: the kit's guide Markdown makes a small, closed set of HTML (node_modules/@almash/kit/src/guides/markdown.ts)
export type HNode = { tag: string; cls: string; attrs: Record<string, string>; kids: HNode[] } | { text: string };
const ENT: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" };
export const unescapeHtml = (s: string) => s.replace(/&(amp|lt|gt|quot|#39);/g, (m) => ENT[m]!);
const VOID = new Set(['img', 'br', 'hr']);
/** The guide HTML as a tree. Linear, no script, no style: only tags, their attributes and text are read. */
export function parseHtml(html: string): HNode[] {
  const root: HNode = { tag: 'root', cls: '', attrs: {}, kids: [] };
  const stack: Array<Extract<HNode, { tag: string }>> = [root];
  const re = /<(\/?)([a-z][a-z0-9]*)((?:\s+[a-z-]+(?:="[^"]*")?)*)\s*(\/?)>|([^<]+)|</gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const top = stack[stack.length - 1]!;
    if (m[5] !== undefined) { top.kids.push({ text: unescapeHtml(m[5]) }); continue; }
    if (!m[2]) { top.kids.push({ text: '<' }); continue; }
    const tag = m[2].toLowerCase();
    if (m[1]) { for (let i = stack.length - 1; i > 0; i--) if (stack[i]!.tag === tag) { stack.length = i; break; } continue; }
    const attrs: Record<string, string> = {};
    for (const a of (m[3] ?? '').matchAll(/([a-z-]+)(?:="([^"]*)")?/gi)) attrs[a[1]!.toLowerCase()] = unescapeHtml(a[2] ?? '');
    const el = { tag, cls: attrs.class ?? '', attrs, kids: [] as HNode[] };
    top.kids.push(el);
    if (!VOID.has(tag) && !m[4]) stack.push(el);
  }
  return root.kids;
}
/** "left:10%;top:5%" as { left: '10%', top: '5%' }; only percentages and numbers are kept. */
export function styleOf(s: string | undefined): Record<string, string> {
  const o: Record<string, string> = {};
  for (const part of (s ?? '').split(';')) { const [k, v] = part.split(':'); if (k && v && /^-?\d+(\.\d+)?(%)?$/.test(v.trim())) o[k.trim()] = v.trim(); }
  return o;
}
export const isEl = (n: HNode): n is Extract<HNode, { tag: string }> => 'tag' in n;
export const textOf = (n: HNode): string => (isEl(n) ? n.kids.map(textOf).join('') : n.text);
export const kidsOf = (n: HNode, tag?: string, cls?: string): Array<Extract<HNode, { tag: string }>> =>
  isEl(n) ? n.kids.filter(isEl).filter((k) => (!tag || k.tag === tag) && (!cls || k.cls.split(' ').includes(cls))) : [];
export const findEl = (n: HNode, tag: string): Extract<HNode, { tag: string }> | null => {
  if (!isEl(n)) return null;
  for (const k of n.kids) { if (isEl(k)) { if (k.tag === tag) return k; const r = findEl(k, tag); if (r) return r; } }
  return null;
};

// ---- the academy (kit learn, src/learn/types.ts pct and store.ts scenesText)
/** "80%" from basis points (8000), as the kit's pct writes it. */
export const bpsPct = (bps: number | null | undefined): string => (bps == null ? '' : `${Math.round(bps / 100)}%`);
/** Scenes as an Admin types them (the kit's scenesText): caption, "- " points, "Say:" line, scenes apart by a blank line. */
export function scenesText(scenes: Array<{ caption: string; points?: string[]; say?: string }>): string {
  return scenes.map((s) => [s.caption, ...(s.points ?? []).map((p) => `- ${p}`), ...(s.say ? [`Say: ${s.say}`] : [])].join('\n')).join('\n\n');
}
export const ACADEMY_STATUS: Record<string, string> = { passed: 'Passed', open: 'Open', locked: 'Locked' };
