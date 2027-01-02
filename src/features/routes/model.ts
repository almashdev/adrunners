import { calendarDay } from '../../lib/clock.ts'
import type { ReadyLine } from '@almash/kit/ready/model'
import type { Track } from '@almash/kit/steps'
import { dollarsCents } from '../../lib/money.ts'
import { DISTRIBUTOR_TILES } from '../partner/copy.ts'

// Routes (0086): the words and the small rules of the distributor's page, the staff pages and the advertiser's delivery
// proof. Pure code, shared by the website and the native app's API (src/server/mobile/partner.ts). The database decides.
export type RouteStatus = 'unassigned' | 'offered' | 'accepted' | 'started' | 'finished' | 'sent_back' | 'approved' | 'cancelled'
export interface MyRoute {
  id: string; name: string; hood: string; area: string; instructions: string | null; streets: string | null; map: string | null; doors_planned: number; doors_done: number | null
  due_from: string; due_to: string; status: RouteStatus; flyers?: boolean; back_reason: string | null; started_at: string | null; finished_at: string | null
  photos: Array<{ id: string; taken_at: string; place: boolean }>; problems: Array<{ id: string; kind: string; note: string | null; at: string }>
}
export interface MyRoutes { name: string; today: string; rate_per_1000_cents: number; photos_min: number; photos_doors_each: number; photos_max: number; photo_max_mb: number; routes: MyRoute[]
  money?: { waiting_cents: number; owed_cents: number; paid_cents: number }; steps?: Track | null
  /** what is coming and what it pays (0205) */ forecast?: Forecast; /** a document that needs them */ document_need?: string | null; /** the program terms wait for a signature (0206) */ terms_to_sign?: boolean }
export interface Forecast { rows: Array<{ id: string; name: string; hood: string; due_from: string; due_to: string; status: string; doors: number; cents: number }>; yours_cents: number; offered_cents: number }
export interface DeliveryProofData {
  number: string; area: string | null; doors: number; other_doors: number; first_on: string; last_on: string; photo_count: number
  hoods: Array<{ hood: string; doors: number; first_on: string; last_on: string }>; photos: Array<{ id: string; hood: string; on: string }>; points: Array<[number, number]>
}

/** Good to go or Not yet, before a distributor starts a route they accepted. */
export const routeReady = (r: Pick<MyRoute, 'due_from' | 'due_to' | 'flyers'>, today: string): ReadyLine[] => [
  { key: 'day', label: 'The first day is here', done: r.due_from <= today, hint: `You can start on ${dueWords(r.due_from, r.due_from)}.` },
  { key: 'flyers', label: 'The flyers are ready', done: r.flyers !== false, hint: 'Our office tells you when to pick them up. Call us before you go out.' }
]

export const LINK_TOKEN = /^[0-9a-f]{64}$/
export const ROUTE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

/** What the distributor reads for each step. */
export const MY_WORD: Record<string, string> = { offered: 'New: accept or decline', accepted: 'Accepted', started: 'You are on this route', sent_back: 'Needs one more thing', finished: 'Being checked', approved: 'Confirmed' }
/** What Operations reads. */
export const STAFF_WORD: Record<string, string> = { unassigned: 'Unassigned', offered: 'Offered', accepted: 'Accepted', started: 'Under way', finished: 'Waiting for review', sent_back: 'Sent back', approved: 'Confirmed', cancelled: 'Cancelled' }
export const PROBLEM: Record<string, string> = { no_flyers: 'No flyers or no junk mail sign', dog: 'Dog', building_closed: 'Building closed', unsafe: 'Not safe', other: 'Something else' }
export const EVENT: Record<string, string> = { offered: 'Offered', removed: 'Taken off', changed: 'Changed', accepted: 'Accepted', declined: 'Declined', started: 'Started', finished: 'Finished', sent_back: 'Sent back', approved: 'Confirmed', cancelled: 'Cancelled' }
export const RULES: readonly string[] = [
  'Skip every door with a "no flyers", "no junk mail" or "no soliciting" sign.',
  'Never open a mailbox. Hang the piece on the door handle.',
  'Take a photo of the hung piece or the street. No faces and no licence plates.',
  'Stay on the walkway. Skip the door if there is a loose dog or it does not feel safe.'
]
export const RULES_DONE = 'I skipped every door with a no flyers or no junk mail sign.'
export const PORTAL = { tag: 'Your routes', none: 'No routes right now. We email you when there is one for you.', statement: 'Your pay statement and documents', expired: 'This link has expired. Ask us for a new one.' }

/** The money first: the same three amounts as on the statement. */
export const moneyTiles = (m: MyRoutes['money']): Array<{ label: string; value: string }> =>
  m ? DISTRIBUTOR_TILES.map((label, i) => ({ label, value: dollarsCents([m.waiting_cents, m.owed_cents, m.paid_cents][i]!) || '$0.00' })) : []

/** One photo for so many doors, never under the minimum and never over the most a route holds (app.route_photos_needed). */
export const photosNeeded = (doors: number, s: Pick<MyRoutes, 'photos_min' | 'photos_doors_each' | 'photos_max'>): number =>
  Math.min(Math.max(s.photos_min, Math.ceil(Math.max(0, doors) / Math.max(1, s.photos_doors_each)), 1), Math.max(1, s.photos_max))

/** The most photos picked at once. */
export const PICK_MOST = 30
const HOUR = 3600_000
/** The open route a picked photo belongs to: the one it was picked on, or the one that had begun when it was taken. Null: taken before any of them. */
export function routeOfPhoto(takenAt: string | undefined, chosen: string, routes: Array<{ id: string; status: string; started_at: string | null }>): string | null {
  const t = takenAt ? Date.parse(takenAt) : NaN
  if (Number.isNaN(t)) return chosen
  const begun = routes.filter((r) => (r.status === 'started' || r.status === 'sent_back') && r.started_at && t >= Date.parse(r.started_at) - HOUR)
  return begun.some((r) => r.id === chosen) ? chosen : begun.sort((a, b) => Date.parse(b.started_at!) - Date.parse(a.started_at!))[0]?.id ?? null
}
/** What to say after photos were picked. */
export function pickedWords(n: { here: number; other: number; early: number; bad: number; over: number }): string | null {
  const c = (x: number) => `${x} ${x === 1 ? 'photo' : 'photos'}`
  return [n.here && `${c(n.here)} added.`, n.other && `${c(n.other)} went to your other open route, by the time they were taken.`, n.early && `${c(n.early)} left out: taken before you started.`,
    n.bad && `${c(n.bad)} could not be read.`, n.over && `${PICK_MOST} at once is the most. Add the other ${n.over} next.`].filter(Boolean).join(' ') || null
}

/** Pay for a number of doors at a rate per 1,000, rounded to the cent as the drop is (0056). */
export const payCents = (doors: number, ratePer1000Cents: number): number => Math.round((doors * ratePer1000Cents) / 1000)

export type Group = 'now' | 'today' | 'coming' | 'check' | 'done'
export const GROUP_WORD: Record<Group, string> = { now: 'Now', today: 'Today', coming: 'Coming up', check: 'Being checked', done: 'Confirmed' }
export const groupOf = (r: Pick<MyRoute, 'status' | 'due_from'>, today: string): Group =>
  r.status === 'started' || r.status === 'sent_back' ? 'now' : r.status === 'finished' ? 'check' : r.status === 'approved' ? 'done' : r.due_from <= today ? 'today' : 'coming'
export function groups(d: Pick<MyRoutes, 'today' | 'routes'>): Array<{ key: Group; title: string; routes: MyRoute[] }> {
  return (['now', 'today', 'coming', 'check', 'done'] as const).map((key) => ({ key, title: GROUP_WORD[key], routes: d.routes.filter((r) => groupOf(r, d.today) === key) })).filter((g) => g.routes.length)
}
export const dueWords = (from: string, to: string): string => (from === to ? calendarDay(from) : `${calendarDay(from)} to ${calendarDay(to)}`)
export const routeLine = (r: Pick<MyRoute, 'hood' | 'area' | 'doors_planned'>): string => `${r.hood}, ${r.area}. ${r.doors_planned.toLocaleString('en-CA')} doors.`
export const payLine = (doors: number, rate: number): string => `${doors.toLocaleString('en-CA')} doors at ${dollarsCents(rate)} per 1,000 is ${dollarsCents(payCents(doors, rate)) || '$0.00'}.`

/** The one thing to do now, across every route. `route` opens that route, `to` another page of theirs. Null: there is nothing. */
export interface MyNext { title: string; why: string; button: string; route?: string; to?: 'terms' | 'documents' }
export function myNext(d: Pick<MyRoutes, 'today' | 'routes' | 'photos_min' | 'photos_doors_each' | 'photos_max' | 'document_need' | 'terms_to_sign'>): MyNext | null {
  const by = (...s: string[]) => d.routes.filter((r) => s.includes(r.status)).sort((a, b) => a.due_to.localeCompare(b.due_to))
  const [back] = by('sent_back'), [on] = by('started'), [offer] = by('offered'), mine = by('accepted').sort((a, b) => a.due_from.localeCompare(b.due_from))[0]
  if (back) return { title: `Put ${back.name} right`, why: back.back_reason ?? 'Our office sent it back.', button: 'Open the route', route: back.id }
  if (on) { const left = photosNeeded(on.doors_planned, d) - on.photos.length; return { title: `Finish ${on.name}`, why: left > 0 ? `${left} more ${left === 1 ? 'photo' : 'photos'}, then your door count.` : 'You have the photos. Enter your door count.', button: 'Open the route', route: on.id } }
  if (d.terms_to_sign) return { title: 'Sign the program terms', why: 'Read them and sign on your phone. It takes about 3 minutes.', button: 'Read and sign', to: 'terms' }
  if (mine && mine.due_from <= d.today) return { title: `Start ${mine.name}`, why: `Deliver it by ${dueWords(mine.due_to, mine.due_to)}.`, button: 'Open the route', route: mine.id }
  if (offer) return { title: `Answer the offer: ${offer.name}`, why: `${offer.doors_planned.toLocaleString('en-CA')} doors, ${dueWords(offer.due_from, offer.due_to)}. Accept it or give it back.`, button: 'See the route', route: offer.id }
  if (d.document_need) return { title: `Send your document: ${d.document_need}`, why: 'We need a new one. A photo or a PDF is fine.', button: 'Open your documents', to: 'documents' }
  return mine ? { title: `Next: ${mine.name}`, why: `You can start on ${dueWords(mine.due_from, mine.due_from)}.`, button: 'See the route', route: mine.id } : null
}
/** What is coming, in words: one line for each route and the two totals. Null when nothing is coming. */
export function forecastWords(f: Forecast | undefined): { rows: Array<{ id: string; name: string; line: string; pay: string }>; totals: string[] } | null {
  if (!f || f.rows.length === 0) return null
  return { rows: f.rows.map((r) => ({ id: r.id, name: r.name, line: `${dueWords(r.due_from, r.due_to)}. ${r.doors.toLocaleString('en-CA')} doors.${r.status === 'offered' ? ' Not accepted yet.' : ''}`, pay: dollarsCents(r.cents) || '$0.00' })),
    totals: [f.yours_cents > 0 && `Your routes: ${dollarsCents(f.yours_cents)}.`, f.offered_cents > 0 && `Offers you can still accept: ${dollarsCents(f.offered_cents)}.`].filter((x): x is string => !!x) }
}
export const FORECAST = { title: 'What is coming', note: 'A forecast. You are paid for the doors you deliver, once we confirm the route.' }

/** Staff list filters. */
export interface StaffRoute { id: string; run_id: string; run_date: string; area: string; name: string; hood: string; doors_planned: number; doors_done: number | null; due_from: string; due_to: string; status: RouteStatus
  distributor_id: string | null; distributor: string | null; late: boolean; started_at: string | null; finished_at: string | null; photos: number; problems: number }
export const SHOW = { open: 'All open', unassigned: 'Unassigned', today: 'Today', late: 'Late', review: 'Waiting for review', done: 'Confirmed' } as const
export type Show = keyof typeof SHOW
export const isShow = (v: unknown): v is Show => typeof v === 'string' && Object.hasOwn(SHOW, v)
export function shown(r: StaffRoute, show: Show, today: string): boolean {
  switch (show) {
    case 'unassigned': return r.status === 'unassigned'
    case 'today': return !['approved', 'finished'].includes(r.status) && r.due_from <= today && r.due_to >= today
    case 'late': return r.late
    case 'review': return r.status === 'finished'
    case 'done': return r.status === 'approved'
    default: return r.status !== 'approved'
  }
}

/** What a phone sends with a photo or a step. Numbers become short strings the database reads; anything else is left out. */
export function readPlace(o: Record<string, unknown>): { lat?: string; lng?: string; accuracy?: string } {
  const n = (v: unknown, max: number): number | null => { const x = typeof v === 'number' ? v : typeof v === 'string' && /^-?\d{1,3}(\.\d{1,15})?$/.test(v.trim()) ? Number(v) : NaN; return Number.isFinite(x) && Math.abs(x) <= max ? x : null }
  const lat = n(o.lat, 90), lng = n(o.lng, 180), acc = Number(o.accuracy)
  if (lat === null || lng === null) return {}
  return { lat: lat.toFixed(6), lng: lng.toFixed(6), ...(o.accuracy !== undefined && o.accuracy !== '' && Number.isFinite(acc) && acc >= 0 && acc < 1_000_000 ? { accuracy: String(Math.round(acc)) } : {}) }
}
const STEPS = ['accept', 'decline', 'start', 'problem', 'photo_remove', 'finish'] as const
/** The body of one step on the distributor's page as the database reads it, or null. */
export function readStep(b: Record<string, unknown> | null): Record<string, string> | null {
  if (!b || !STEPS.includes(b.what as (typeof STEPS)[number]) || typeof b.id !== 'string' || !ROUTE_ID.test(b.id)) return null
  const s = (k: string, max: number): Record<string, string> => (typeof b[k] === 'string' || typeof b[k] === 'number' ? { [k]: String(b[k]).slice(0, max) } : {})
  if (b.item !== undefined && !(typeof b.item === 'string' && ROUTE_ID.test(b.item))) return null
  if (b.what === 'photo_remove' && b.item === undefined) return null
  return { what: b.what as string, id: b.id, ...s('item', 36), ...s('reason', 500), ...s('kind', 20), ...s('note', 1000), ...s('doors', 6), ...(b.rules === true || b.rules === 'true' ? { rules: 'true' } : {}), ...readPlace(b) }
}
