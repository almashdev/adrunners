import { safeGlance, sayer, timeWords, type Board, type BoardChoice, type BoardRow, type GlanceLook, type GlanceTone, type GlanceView, type Live, type Vocab } from '@almash/kit/glance';

// What the phone shows outside the app (REQ-120): the widget and the Lock Screen and Dynamic Island card, from the facts of
// app.glance_facts (0114). A Lock Screen is public, so every text is one of these phrases with a request number, a count or a
// day in it; the kit takes out anything else. Pure: the app's route and the minute tick share it.
const say = {
  mine: 'Your slots', routes: 'Your routes', team: 'Today', slot: 'Slot {ref}',
  nextDrop: 'Next drop', outNow: 'Out now', onStreets: 'Your run is out', walking: 'Your drop is on', walkingStep: 'A route of your run is being delivered', delivering: 'Delivering',
  quote: 'Quote ready', toPay: 'Quotes to answer', proof: 'Proof to check', proofs: 'Proofs to check', artwork: 'Artwork needed', artworks: 'Artwork to send', booked: 'Booked', noDrops: 'No other drops booked',
  onRoute: 'On a route', running: 'Route in progress', doors: '{n} doors', oneDoor: '1 door', back: 'Route sent back', backLong: 'One more thing to do', offer: 'New route offer', offerLong: 'Accept or decline', next: 'Next route', noRoutes: 'No other routes', late: 'Late',
  nextRun: 'Next run', runsOut: '{n} runs out now', oneOut: '1 run out now', lateRoutes: 'Late routes', lateRoute: 'Late route', requests: 'New slot requests', request: 'New slot request', approvals: 'Waiting for approval', todos: 'To dos', clear: 'Nothing is waiting',
  // the corner of the widget, and the names under Edit Widget (kit 0.71)
  chipLate: '{n} late', chipAsks: '{n} to do', drops: 'Your drops', asks: 'Waiting for you', runs: 'Runs', runsOk: 'No late routes'
} as const;
export const VOCAB: Vocab = { phrases: say };
const t = sayer(VOCAB);
const clock = timeWords('America/Toronto');

export type GlanceFacts =
  | { kind: 'advertiser'; drops: Array<{ number: string; day: string; out: boolean }>; walking: Array<{ run: string; day: string; since: string }>; quotes: Array<{ number: string; ends: string | null }>; proofs: string[]; artwork: Array<{ number: string; due: string | null }> }
  | { kind: 'distributor'; today: string; routes: Array<{ id: string; status: string; doors: number; from: string; to: string; since: string | null }> }
  | { kind: 'staff'; role: string; next: string | null; out: number; late: number; requests: number; approvals: number; todos: number }
  /** Access ended: the phone shows nothing. */
  | { kind: 'none' };

/** A calendar day as words: "Today", "Fri Jan 15". Noon in Toronto is on that day, whatever the season. */
const day = (d: string | null, now: number): string => (d ? clock.day(d.length === 10 ? `${d}T17:00:00Z` : d, now) : '');
const count = (n: number) => String(Math.min(n, 9999));
const doors = (n: number) => (n === 1 ? say.oneDoor : n <= 9999 ? t('doors', { n }) : '');
type View = { board: Board | null; more?: BoardChoice[]; live: Live[] };
/** The one thing that needs somebody, in the corner of the widget. */
const chip = (n: number, phrase: 'chipLate' | 'chipAsks'): Board['chip'] => (n > 0 ? { text: t(phrase, { n: Math.min(n, 999) }), tone: phrase === 'chipLate' ? 'bad' : 'warn' } : undefined);
const row = (title: string, note: string, time: string, icon: BoardRow['icon'], tone: GlanceTone, path: string): BoardRow => ({ title, note, time, icon, tone, path });

function advertiser(f: Extract<GlanceFacts, { kind: 'advertiser' }>, now: number): View {
  const path = '/account';
  const live = f.walking.map((w): Live => ({ kind: 'drop', id: `${w.run}-${w.day.replace(/-/g, '')}`, icon: 'route', title: say.walking, step: say.walkingStep, short: say.delivering, startsAt: w.since, endsAt: null, staleAt: null, path }));
  const asks = [
    ...f.quotes.map((q) => row(say.quote, t('slot', { ref: q.number }), '', 'done', 'good', path)),
    ...f.proofs.map((n) => row(say.proof, t('slot', { ref: n }), '', 'print', 'warn', path)),
    ...f.artwork.map((a) => row(say.artwork, t('slot', { ref: a.number }), day(a.due, now), 'alert', 'warn', path))
  ];
  const [first] = f.drops;
  if (!first && !asks.length) return { board: null, live };
  const dropLead: Board['lead'] | null = first
    ? { value: first.out ? say.outNow : day(first.day, now), label: first.out ? say.onStreets : say.nextDrop, icon: first.out ? 'route' : 'calendar', tone: first.out ? 'good' : 'brand', until: null, path } : null;
  const askLead: Board['lead'] = f.quotes.length ? { value: String(f.quotes.length), label: say.toPay, icon: 'done', tone: 'good', until: null, path }
    : f.proofs.length ? { value: String(f.proofs.length), label: say.proofs, icon: 'print', tone: 'warn', until: null, path }
      : { value: String(f.artwork.length), label: f.artwork.length ? say.artworks : say.clear, icon: f.artwork.length ? 'alert' : 'done', tone: f.artwork.length ? 'warn' : 'good', until: null, path };
  const drops = f.drops.map((d) => row(t('slot', { ref: d.number }), d.out ? say.onStreets : say.booked, d.out ? '' : day(d.day, now), 'calendar', 'quiet', path));
  const board: Board = { title: say.mine, path, lead: dropLead ?? askLead, rows: [...asks, ...drops].slice(0, 3), nothing: say.noDrops, chip: chip(asks.length, 'chipAsks') };
  // a choice only when the two boards differ
  const more: BoardChoice[] = dropLead ? [{ name: say.drops, board: { title: say.drops, path, lead: dropLead, rows: drops.slice(0, 3), nothing: say.noDrops } }, { name: say.asks, board: { title: say.asks, path, lead: askLead, rows: asks.slice(0, 3), nothing: say.clear } }] : [];
  return { board, more, live };
}

function distributor(f: Extract<GlanceFacts, { kind: 'distributor' }>, now: number): View {
  const path = '/my-routes';
  const live = f.routes.filter((r) => r.status === 'started').map((r): Live => ({ kind: 'route', id: r.id, icon: 'route', title: say.running, step: doors(r.doors), short: say.onRoute, startsAt: r.since, endsAt: null, staleAt: null, path }));
  const [first] = f.routes;
  if (!first) return { board: null, live };
  const isLate = (r: { to: string }) => r.to < f.today;
  const when = (r: { from: string; to: string }) => (isLate(r) ? say.late : day(r.from < f.today ? f.today : r.from, now));
  const lead: Board['lead'] = first.status === 'started' ? { value: say.onRoute, label: doors(first.doors) || say.running, icon: 'route', tone: 'good', until: null, path }
    : first.status === 'sent_back' ? { value: say.back, label: say.backLong, icon: 'alert', tone: 'warn', until: null, path }
      : first.status === 'offered' ? { value: say.offer, label: say.offerLong, icon: 'alert', tone: 'brand', until: null, path }
        : { value: when(first), label: say.next, icon: 'calendar', tone: isLate(first) ? 'bad' : 'brand', until: null, path };
  const words: Record<string, string> = { started: say.running, sent_back: say.back, offered: say.offer, accepted: say.next };
  const rows = f.routes.map((r) => row(words[r.status] ?? say.next, doors(r.doors), r.status === 'started' ? '' : when(r), r.status === 'offered' || r.status === 'sent_back' ? 'alert' : 'route', isLate(r) ? 'bad' : r.status === 'sent_back' ? 'warn' : r.status === 'accepted' ? 'quiet' : 'brand', path));
  return { board: { title: say.routes, path, lead, rows: rows.slice(0, 3), nothing: say.noRoutes, chip: chip(f.routes.filter(isLate).length, 'chipLate') }, live };
}

function staff(f: Extract<GlanceFacts, { kind: 'staff' }>, now: number): View {
  const may = (roles: readonly string[]) => roles.includes(f.role);
  const field = may(['admin', 'ops']), sells = may(['admin', 'sales']);
  const ask = (n: number, title: string, icon: BoardRow['icon'], tone: GlanceTone, path: string): BoardRow[] => (n > 0 ? [row(title, '', count(n), icon, tone, path)] : []);
  const late = field ? ask(f.late, f.late === 1 ? say.lateRoute : say.lateRoutes, 'route', 'bad', '/staff/routes') : [];
  const waiting = [...(sells ? ask(f.requests, f.requests === 1 ? say.request : say.requests, 'person', 'brand', '/staff/bookings') : []), ...ask(f.approvals, say.approvals, 'done', 'warn', '/staff/approvals'), ...ask(f.todos, say.todos, 'job', 'quiet', '/staff/todos')];
  const number = (n: number, label: string, icon: BoardRow['icon'], path: string): Board['lead'] => ({ value: count(n), label, icon, tone: n ? 'brand' : 'good', until: null, path });
  const runLead: Board['lead'] | null = f.out > 0 ? { value: say.outNow, label: f.out === 1 ? say.oneOut : t('runsOut', { n: Math.min(f.out, 9999) }), icon: 'route', tone: 'good', until: null, path: '/staff/runs' }
    : f.next ? { value: day(f.next, now), label: say.nextRun, icon: 'calendar', tone: 'brand', until: null, path: '/staff/runs' } : null;
  const corner = chip(field ? f.late : 0, 'chipLate');
  const more: BoardChoice[] = [
    ...(field && runLead ? [{ name: say.runs, board: { title: say.runs, path: '/staff/runs', lead: runLead, rows: late, nothing: say.runsOk, chip: corner } }] : []),
    { name: say.asks, board: { title: say.asks, path: '/staff', lead: sells ? number(f.requests, say.requests, 'person', '/staff/bookings') : number(f.todos, say.todos, 'job', '/staff/todos'), rows: waiting.slice(sells && f.requests > 0 ? 1 : 0).filter((r) => sells || r.title !== say.todos), nothing: say.clear } }
  ];
  return { board: { title: say.team, path: '/staff', lead: runLead ?? number(f.todos, say.todos, 'job', '/staff/todos'), rows: [...late, ...waiting].slice(0, 3), nothing: say.clear, chip: corner }, more, live: [] };
}

/** The phone's view of one person, with everything that may not be on a Lock Screen taken out. */
export function glanceView(f: GlanceFacts, now = Date.now()): { view: GlanceView; refused: string[] } {
  const v: View = f.kind === 'advertiser' ? advertiser(f, now) : f.kind === 'distributor' ? distributor(f, now) : f.kind === 'staff' ? staff(f, now) : { board: null, live: [] };
  return safeGlance({ at: new Date(now).toISOString(), ...v }, VOCAB);
}

/** The card's colours when the server starts it (the app's own: apps/adrunners-native/src/theme.ts; a test keeps them the same). */
export const LOOK: GlanceLook = { name: 'AdRunners', scheme: 'adrunners', symbol: 'megaphone.fill',
  light: { bg: '#FFFFFF', card: '#E6F3FA', text: '#0D0D0D', dim: '#5B5650', brand: '#1872AD', good: '#1E6B4A', warn: '#A14A00', bad: '#A3271D' },
  dark: { bg: '#172027', card: '#1F2C35', text: '#ECF2F5', dim: '#A9B8C0', brand: '#71C0F0', good: '#6FCF9F', warn: '#F0A060', bad: '#FF8A80' } };
/** The first app version that can draw a card. */
export const GLANCE_MIN_APP = '1.1.0';
