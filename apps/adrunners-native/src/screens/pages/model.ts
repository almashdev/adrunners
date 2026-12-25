// Staff pages in the app (server: src/server/mobile/pages.ts, routes: src/features/mobile/routes-pages.ts). Pure code, tested in pages.test.ts.
import { seg, type Answer } from '@almash/kit/native-app/api-core';

export interface PersonPage { handle: string; name: string; headline: string | null; bio: string | null; photo: string | null; badge: boolean; items_title: string; items: Array<{ id: string; title: string; href: string; note?: string | null }>; ref_days: number }
export interface PlanCard { key: string; name: string; blurb: string; price: string; period: string; mine: boolean; lines: Array<{ text: string; has: boolean }>; action: 'choose' | 'pay' | 'cancel' | 'resume' | null; button: string | null }
export interface MyPageData {
  name: string; origin: string; cname: string; items_title: string; photo: string | null; choices: Array<{ id: string; title: string; note?: string | null }>;
  mine: { on: boolean; item_limit: number | null; own_domain: boolean; badge: boolean; page: null | { handle: string; name: string; headline: string | null; bio: string | null; items: string[]; status: 'draft' | 'live'; live: boolean; taken_down: boolean; taken_down_reason: string | null;
    domain: null | { name: string; token: string; verified: boolean; checked_at: string | null; live: boolean } } };
  plan: { notice: { tone: 'info' | 'warn'; text: string } | null; cards_off: string | null; cards: PlanCard[]; receipts: Array<{ number: string; paid_at: string; price: string }> };
}
export interface PageRow { id: string; name: string; active: boolean; sales: boolean; handle: string | null; live: boolean | null; taken_down: boolean; reason: string | null; domain: string | null; domain_live: boolean | null; plan: string; source: 'card' | 'granted' | null; status: string | null; period_end: string | null; ending: boolean; note: string | null }
export interface PagesList { mrr_cents: number; rows: PageRow[]; settings: { on: boolean; plans: Array<{ key: string; price_cents: number; limits: { items: number | null } }>; page: { on: boolean; ref_days: number; reserved: string[]; blocked_words: string[] } } }
export interface Changed { message: string; go: string | null; page: MyPageData | null }

interface Client { get: <T>(p: string) => Promise<Answer<T>>; post: <T>(p: string, b: Record<string, unknown>) => Promise<Answer<T>> }
export const personApi = (c: Client) => ({
  page: (handle: string) => c.get<PersonPage>(`/page/${seg(handle)}`),
  write: (handle: string, b: { name: string; email: string; phone: string; message: string }) => c.post<{ message: string }>(`/page/${seg(handle)}`, b)
});
export const mineApi = (c: Client) => ({ read: () => c.get<MyPageData>('/staff/my-page'), act: (b: Record<string, unknown>) => c.post<Changed>('/staff/my-page', b) });

export const first = (name: string) => name.trim().split(/\s+/)[0] ?? '';
/** The address as it is typed: small letters, digits and single dashes, at most 30. A dash at the end stays while typing. */
export const typedHandle = (v: string) => v.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+/, '').slice(0, 30);
export const handleOf = (name: string) => typedHandle(name).replace(/-+$/, '');

export interface Draft { name: string; handle: string; headline: string; bio: string; items: string[] }
/** The editor's start: what was saved, without areas and runs that are over; before the first save, the person's name. */
export function draftOf(d: Pick<MyPageData, 'name' | 'mine' | 'choices'>): Draft {
  const g = d.mine.page, now = new Set(d.choices.map((c) => c.id));
  return g ? { name: g.name, handle: g.handle, headline: g.headline ?? '', bio: g.bio ?? '', items: g.items.filter((i) => now.has(i)) } : { name: d.name, handle: handleOf(d.name), headline: '', bio: '', items: [] };
}
/** What stops the save, or null. The database checks the same and more. */
export function draftProblem(f: Draft, limit: number | null): string | null {
  if (!f.name.trim()) return 'Add your name.';
  if (!/^[a-z0-9](-?[a-z0-9]){2,29}$/.test(f.handle)) return 'Pick a page address of 3 to 30 letters and numbers.';
  return limit !== null && f.items.length > limit ? `Your plan shows up to ${limit}. Take off ${f.items.length - limit}.` : null;
}
/** The line under a person's name in the Admin list. */
export function planLine(r: Pick<PageRow, 'plan' | 'source' | 'status' | 'period_end' | 'ending' | 'note'>, day: (iso: string | null) => string): string {
  if (r.plan !== 'pro') return 'Free';
  if (r.source === 'granted') return `Pro, included${r.period_end ? ` until ${day(r.period_end)}` : ''}${r.note ? `. ${r.note}` : ''}`;
  return r.status === 'past_due' ? 'Pro, the payment did not go through' : `Pro, ${r.ending ? 'ends' : 'renews'} ${day(r.period_end)}`;
}

/** The page a person came through, kept on the phone for as long as the site keeps its cookie. */
export const keepRef = (handle: string, days: number, now = Date.now()) => JSON.stringify({ handle, until: now + Math.max(1, days) * 86_400_000 });
export function readRef(v: string | null, now = Date.now()): string | undefined {
  try { const o = JSON.parse(v ?? '') as { handle?: unknown; until?: unknown }; return typeof o.handle === 'string' && typeof o.until === 'number' && o.until > now ? o.handle : undefined; } catch { return undefined; }
}
