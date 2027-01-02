// Scan tracking, campaign pages, results, the designer and the waitlist: shapes and pure helpers (no React Native import),
// tested in results.test.ts. Server twins: src/features/results/model.ts, src/features/design and src/features/waitlist/rules.ts.
import { query, seg, type Answer } from '@almash/kit/native-app/api-core';
import { pageColours, paper } from '../../tokens.ts';

export interface LandingPage { slug: string; status: 'draft' | 'review' | 'live' | 'off'; ended: boolean; checked: boolean; waiting?: boolean; staff_note: string | null; business: string; headline: string; offer: string; points: string[];
  offer_code: string | null; hours: string | null; phone: string | null; address: string | null; colour: string; notify_email: string | null; ends_on: string | null; logo: string | null; photo: string | null }
export interface DayCount { day: string; scans: number; enquiries: number }
export interface Numbers { scans: number; visitors: number; calls: number; directions: number; views: number; enquiries: number; paid_cents: number; cost_per_scan_cents: number | null; cost_per_enquiry_cents: number | null;
  delivered_at: string | null; jobs: number | null; job_value_cents: number | null; earned_cents: number | null; days: DayCount[] }
export interface Results { number: string; status: string; code: string; target: 'url' | 'page'; url: string | null; landing_on: boolean; landing_asked: boolean; contact: { business: string | null; phone: string | null; email: string | null };
  page: LandingPage | null; results: Numbers; enquiries: Array<{ id: string; name: string; email: string | null; phone: string | null; message: string | null; at: string }> }
/** What the results routes add for the phone: today in Toronto, the counted link and its QR picture (null while our web address is being set up). */
export type PhoneResults = Results & { today: string; scan_url: string | null; qr_svg: string | null };
export interface Changed { message: string; results: PhoneResults | null }
export interface PublicPage { slug: string; ended: false; business: string; headline: string; offer: string; points: string[]; offer_code: string | null; hours: string | null; phone: string | null; address: string | null; colour: string; logo: string | null; photo: string | null; consent: string | null }
export interface EndedPage { ended: true; business: string; colour: string; phone: string | null }
export interface Place { status: 'waiting' | 'offered' | 'claimed' | 'missed' | 'left' | 'closed'; hold_until: string | null; area: string; area_name: string; run_id: string; run_date: string; industry: string; industry_name: string }
export interface RequestStart { hold: { run_id: string; industry: string; token: string; until: string } | null; area: string; run: string; initial: Partial<Record<'slot' | 'industry' | 'quantity' | 'name' | 'business' | 'email' | 'phone' | 'need', string>> & { landing?: boolean } }

export interface Design { v: 1; slot: string; size: string; style: string; industry: string; face: string; main: string; accent: string; business: string; headline: string; offer: string; points: string[]; code: string; fine: string;
  phone: string; web: string; address: string; qr: string; qrLabel: string; back: boolean; backTitle: string; backText: string }
type Pick2 = { id: string; label: string };
export interface DesignOptions { sizes: Pick2[]; slots: Pick2[]; styles: Pick2[]; faces: Pick2[]; limits: Record<string, number>;
  templates: Array<Pick2 & { style: string; face: string; main: string; accent: string; headline: string; points: string[] }> }
export interface DesignCheck { level: 'stop' | 'warn' | 'ok'; text: string }
export interface Preview { sides: string[]; checks: DesignCheck[] }
export type PictureId = 'logo' | 'photo';
export interface Picture { w: number; h: number; data: string }
export type Pictures = Partial<Record<PictureId, Picture>>;

/** New run dates by email: the areas to pick from, and with a private link what this person has now. Server: src/server/mobile/results.ts. */
export interface RunNews { options: Array<{ id: string; label: string }>; open?: boolean; email?: string; state?: 'asked' | 'on' | 'off'; on?: boolean; new_areas?: boolean; areas?: string[] }
/** A call booked from a private link. Server twin: src/features/calls/model.ts. */
export interface CallPage { kind: 'advertiser' | 'distributor'; number: string | null; open: boolean; phone_end: string; minutes: number; call: { id: string; starts_at: string; about: string | null } | null; slots: string[] }
/** The available times under their Toronto day, in order. */
export function slotsByDay(slots: readonly string[], dayOf: (iso: string) => string): Array<{ day: string; slots: string[] }> {
  const out: Array<{ day: string; slots: string[] }> = [];
  for (const s of slots) { const day = dayOf(s), last = out[out.length - 1]; if (last?.day === day) last.slots.push(s); else out.push({ day, slots: [s] }); }
  return out;
}

type Client = { get: <T>(p: string) => Promise<Answer<T>>; post: <T>(p: string, b: unknown) => Promise<Answer<T>> };
type Msg = { message: string };
export function resultsApi(c: Client) {
  return {
    results: (token: string) => c.get<PhoneResults>(`/results/${seg(token)}`),
    change: (token: string, act: string, p: Record<string, unknown>) => c.post<Changed>(`/results/${seg(token)}`, { do: act, p }),
    page: (slug: string) => c.get<PublicPage | EndedPage>(`/campaign/${seg(slug)}`),
    tap: (slug: string, k: 'view' | 'call' | 'directions') => c.post<Msg>(`/campaign/${seg(slug)}`, { k }),
    enquire: (slug: string, b: { name: string; email: string; phone: string; message: string; consent: boolean }) => c.post<Msg>(`/campaign/${seg(slug)}`, { ...b, website: '' }),
    designOptions: () => c.get<DesignOptions>('/design/options'),
    preview: (design: Design, sizes: Partial<Record<PictureId, { w: number; h: number }>>, token?: string) => c.post<Preview>('/design/preview', { design, sizes, token }),
    pdf: (design: Design, pictures: Partial<Record<PictureId, string>>) => c.post<{ name: string; pdf: string }>('/design/pdf', { design, pictures }),
    attach: (token: string, design: Design, pictures: Partial<Record<PictureId, string>>) => c.post<Msg>('/design/attach', { token, design, pictures }),
    start: (hold?: string, again?: string) => c.get<RequestStart>(`/request/start${query({ hold, again })}`),
    join: (b: { run_id: string; industry: string; name: string; email: string; business_name: string; phone: string }) => c.post<Msg>('/waitlist', { ...b, website: '' }),
    place: (token: string) => c.get<Place>(`/waitlist/${seg(token)}`),
    leave: (token: string) => c.post<Msg>(`/waitlist/${seg(token)}/leave`, {}),
    runNews: (key?: string) => c.get<RunNews>(key ? `/run-news/${seg(key)}` : '/run-news'),
    runNewsSave: (key: string | undefined, b: { areas: string[]; new_areas: boolean; email?: string; what?: 'save' | 'stop' }) => c.post<Msg>(key ? `/run-news/${seg(key)}` : '/run-news', { ...b, website: '' }),
    call: (token: string) => c.get<CallPage>(`/call/${seg(token)}`),
    callDo: (token: string, b: { at?: string; phone?: string; about?: string; do?: 'cancel' }) => c.post<{ message: string; page: CallPage | null }>(`/call/${seg(token)}`, b)
  };
}

/** One value per day with no holes, the last `max` days; the first week always shows whole. */
export function fillDays(days: DayCount[], today: string, max = 30): DayCount[] {
  if (!days.length) return [];
  const by = new Map(days.map((d) => [d.day, d])), first = [...by.keys()].sort()[0]!, out: DayCount[] = [];
  for (let t = Date.parse(`${today}T12:00:00Z`), i = 0; i < max; i++, t -= 86_400_000) {
    const day = new Date(t).toISOString().slice(0, 10);
    if (day < first && i >= 7) break;
    out.unshift(by.get(day) ?? { day, scans: 0, enquiries: 0 });
  }
  return out;
}
/** Dollars back for each dollar paid, one decimal, or null when it cannot be said. */
export const returnTimes = (n: Pick<Numbers, 'earned_cents' | 'paid_cents'>): number | null => (n.earned_cents !== null && n.paid_cents > 0 ? Math.round((n.earned_cents / n.paid_cents) * 10) / 10 : null);
export const isToken = (v: string | undefined): v is string => /^[0-9a-f]{64}$/.test(v ?? '');
/** The request a design is for: /design?request=... in the app, /design#request=... in a link from the website. */
export const designToken = (path: string): string => { const t = /[?#&]request=([0-9a-f]{64})(?:&|#|$)/.exec(path)?.[1]; return t ?? ''; };

type Run = { id: string; run_date: string; open_slots: number; taken: string[] };
type Area = { slug: string; name: string; runs: Run[]; near?: string[] };
type Hold = { run_id: string; industry: string } | null | undefined;
export const isTaken = (r: Run, industry: string, hold?: Hold): boolean => !!industry && industry !== 'other' && r.taken.includes(industry) && !(hold?.run_id === r.id && hold.industry === industry);
export const isFull = (r: Run, hold?: Hold): boolean => r.open_slots < 1 && hold?.run_id !== r.id;
/** What to offer when a run has no room for this business: the next open run here, then up to three near areas. */
export function otherOptions<A extends Area>(areas: A[], area: A, run: Run, industry: string): Array<{ area: A; run: Run; here: boolean }> {
  const free = (r: Run) => !isFull(r) && !isTaken(r, industry);
  const later = [...area.runs].sort((a, b) => a.run_date.localeCompare(b.run_date)).filter((r) => r.id !== run.id && free(r)), here = later.find((r) => r.run_date >= run.run_date) ?? later[0];
  const near = (area.near ?? []).flatMap((slug) => { const a = areas.find((x) => x.slug === slug), r = a?.runs.find(free); return a && r ? [{ area: a, run: r, here: false }] : []; }).slice(0, 3);
  return [...(here ? [{ area, run: here, here: true }] : []), ...near];
}

/** The open run that costs least, the soonest date first (the website's src/features/request/pick.ts). */
export function pickRun<A extends Area>(areas: A[], rate: Record<string, number>, industry = ''): { area: A; run: A['runs'][number] } | null {
  const open = areas.flatMap((area) => area.runs.filter((r) => !isFull(r) && !isTaken(r, industry)).map((run) => ({ area, run, rate: rate[area.name] ?? 1 })));
  const best = open.sort((a, b) => a.rate - b.rate || a.run.run_date.localeCompare(b.run.run_date) || a.area.name.localeCompare(b.area.name))[0];
  return best ? { area: best.area, run: best.run } : null;
}
export const pickedNote = (area: string, date: string): string => `We picked ${area}, ${date}: the lowest price with a place still open. If it fills first, we offer you the next date at the same price. Change anything you like.`;
export const PICKED_MESSAGE = 'We picked the run: the next date at the same price is fine.';

/** Black or white, whichever reads better on a colour (WCAG contrast). */
export function onColour(hex: string): string {
  const lum = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i]!, 0);
  return 1.05 / (lum + 0.05) >= (lum + 0.05) / 0.056 ? paper.white : paper.text;
}
/** A start design in the shape the server reads. */
export function startDesign(t: DesignOptions['templates'][number], keep: Partial<Design> = {}): Design {
  return { v: 1, slot: 'door_hanger', size: '4x11', business: '', phone: '', web: '', address: '', offer: '', code: '', fine: '', qr: '', qrLabel: 'Scan me', back: true, backTitle: 'What we do', backText: '', ...keep,
    style: t.style, industry: t.id, face: t.face, main: t.main, accent: t.accent, headline: t.headline, points: [...t.points] };
}
/** The server's drawing with the phone's own pictures put in. */
export const withPictures = (svg: string, pics: Pictures): string => svg.replace(/href="pic:(logo|photo)"/g, (all, id: PictureId) => (pics[id] ? `href="${pics[id]!.data}"` : all));
export const PAGE_STATE: Record<LandingPage['status'], string> = { draft: 'Draft, only you see it', review: 'With us for a quick check', live: 'Live', off: 'Taken down' };
export const COLOURS: readonly string[] = pageColours;
