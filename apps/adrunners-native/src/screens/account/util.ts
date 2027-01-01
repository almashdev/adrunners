import type { EstimateConfig } from './api.ts';
// REQ-094 account area: pure helpers (no React Native import), tested in util.test.ts.

/** The query of a site path as a map: "/auth/confirm?t=abc&k=signup" -> { t: 'abc', k: 'signup' }. */
export function queryOf(path: string): Record<string, string> {
  const q = (path.split('#')[0] ?? '').split('?')[1] ?? '';
  const out: Record<string, string> = {};
  for (const part of q.split('&')) {
    if (!part) continue;
    const [k, v = ''] = part.split('=');
    try { out[decodeURIComponent(k!)] = decodeURIComponent(v.replace(/\+/g, ' ')); } catch { /* a broken piece is dropped */ }
  }
  return out;
}

/** A path from `?next=`, only when it stays inside the app (a site path), else the fallback. Same rule as the site's safeNext. */
export function safeNext(next: string | undefined, fallback = '/account'): string {
  return next && /^\/(?!\/)[A-Za-z0-9/_\-.?=&%]*$/.test(next) && !next.includes('..') ? next : fallback;
}

export const EMAIL = /^[^@\s,;<>()]+@[^@\s,;<>()]+\.[^@\s,;<>()]{2,}$/;

/** What is still missing from the sign-up form, in the website's words (empty when it can be sent). */
export function signUpMissing(f: { name: string; email: string }): string[] {
  return [!f.name.trim() && 'your name', !EMAIL.test(f.email.trim()) && 'a valid email address'].filter((x): x is string => !!x);
}

/** What is still missing from the slot request form (the website's list, in its words). */
export function requestMissing(f: { area: string; hasRuns: boolean; run: string; runFull: boolean; industry: string; taken: boolean; qty: number; qtyMin: number; qtyMax: number; name: string; business: string; email: string }): string[] {
  const m: string[] = [];
  if (!f.area) m.push('Pick an area');
  if (f.area && f.hasRuns && !f.run) m.push('Pick a run date');
  if (f.run && f.runFull) m.push('That run is full, pick another date or join its waitlist');
  if (!f.industry) m.push('Pick your industry');
  if (f.taken) m.push('Your industry is taken on that run, pick another date or join its waitlist');
  if (!Number.isFinite(f.qty) || f.qty < f.qtyMin || f.qty > f.qtyMax) m.push(`Quantity between ${f.qtyMin.toLocaleString('en-CA')} and ${f.qtyMax.toLocaleString('en-CA')}`);
  if (!f.name.trim()) m.push('Your name');
  if (!f.business.trim()) m.push('Your business name');
  if (!EMAIL.test(f.email.trim())) m.push('A valid email address');
  return m;
}

/** Whole dollars as the site shows an estimate: $1,234. */
export const dollars = (n: number) => `$${n.toLocaleString('en-CA')}`;

/** The pay link out of a pay path, or null: "/pay/abc..." */
export const payLinkOf = (v: string): string | null => (/^[A-Za-z0-9_-]{20,64}$/.test(v) ? v : null);

/** Status words of the site's account page. */
export const STATUS_WORDS: Record<string, string> = { requested: 'Received. We are on it.', quoted: 'Quote ready. Pay to book.', booked: 'Paid and booked on the run.', artwork_ok: 'Artwork approved.', printed: 'Printed.', delivered: 'Delivered.', cancelled: 'Cancelled.' };
/** The same words for a customer who brings printed pieces: there is no artwork to approve and nothing for us to print. */
const OWN_WORDS: Record<string, string> = { artwork_ok: 'Your pieces are here.', printed: 'Packed for the run.' };
/** `money` is the database's word while money is open ('Part paid', 'Waiting for payment'): then nothing says "Paid". */
export function statusWords(b: { status: string; own_prints?: boolean; money?: string | null }): string {
  const word = (b.own_prints && OWN_WORDS[b.status]) || STATUS_WORDS[b.status] || b.status;
  if (!b.money || b.status === 'requested' || (b.status === 'quoted' && b.money !== 'Part paid')) return word;
  return `${b.status === 'booked' ? 'Booked on the run.' : b.status === 'quoted' ? 'Quote ready.' : word} ${b.money === 'Part paid' ? 'A part is still to pay.' : 'The payment is still open.'}`;
}
export const ARTWORK_WORDS: Record<string, string> = { missing: 'Not received yet', received: 'Received, being checked', approved: 'Approved' };
export const PROOF_WORDS: Record<string, string> = { none: 'Not sent yet', sent: 'Ready for you to check', approved: 'Approved', changes: 'Changes asked, a new proof is coming' };
export const CHANGE_WORDS: Record<string, string> = { waiting: 'With our team', approved: 'Done', declined: 'Not possible' };
export const CHANGE_KINDS: Array<[string, string]> = [['move_run', 'Move to another run date'], ['extra_run', 'Add an extra run'], ['cancel', 'Cancel this slot'], ['other', 'Something else']];

/** File types and size the site accepts for artwork (the server reads the real type from the bytes). */
export const ARTWORK_TYPES = ['image/png', 'image/jpeg', 'application/pdf'];
export function artworkProblem(type: string | undefined, bytes: number | undefined, maxMb: number): string | null {
  if (!type || !ARTWORK_TYPES.includes(type)) return 'That file type is not accepted. Upload a PNG, a JPEG or a PDF.';
  if (bytes !== undefined && bytes > maxMb * 1024 * 1024) return `The file is larger than ${maxMb} MB.`;
  return null;
}
export const fileSize = (b: number) => (b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

const day = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-CA', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
/** "Nov 3, 2026" or "Nov 3, 2026 to Nov 5, 2026". */
export const spanWords = (from: string, to: string): string => (from === to ? day(from) : `${day(from)} to ${day(to)}`);

export type Need = 'both' | 'delivery';
type Card = { print_base: Record<string, number>; color_mult: Record<string, number>; sides_mult: Record<string, number>; paper_add: Record<string, number>; freq_mult: Record<string, number> };
const pickOf = (m: Record<string, number>, want: string) => (want in m ? want : Object.keys(m)[0] ?? '');
/** The website's campaign (src/features/request/quick.ts): the price shown and the request sent use this one configuration. */
export function campaignConfig(c: Card, area: string, qty: number, need: Need): EstimateConfig {
  const delivery = { distQuantity: qty, areas: area ? [area] : [], frequency: pickOf(c.freq_mult, 'One-Time') };
  return need === 'delivery' ? { tab: 'Distribution', ...delivery } : { tab: 'Bundle Both', size: pickOf(c.print_base, '4x9'), color: pickOf(c.color_mult, 'Full Colour'), sides: pickOf(c.sides_mult, 'Double Sided'), paper: pickOf(c.paper_add, 'Standard'), printQuantity: qty, ...delivery };
}
