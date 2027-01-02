import 'server-only';
import { buildEmail, isEmailCode, URGENT_TEXT } from '@/emails/catalogue';
import { dollarsCents } from '@/lib/money';
import { emailSite, setting, type SiteData } from '@/lib/site-types';
import { rpc } from './db';
import { calendarFile, type CalendarEvent } from './calendar';
import { mailFrom } from './mail';
import { siteData } from './site';

// Notices (R2): the database writes one row per moment (a quote sent, a payment, a proof, a reminder), whichever
// screen, webhook or job caused it. The minute tick renders each in AdRunners' email look and queues it; an urgent
// one also goes out as a text on the shared line when the advertiser has a phone. The advertiser sees the same notice
// on their request page and in their account. Email is the default channel; text is only for urgent notices.

interface Due { id: string; code: string; audience: 'advertiser' | 'staff' | 'distributor'; urgent: boolean; to: string | null; phone: string | null; vars: Record<string, unknown> }

const money = (cents: unknown): string | undefined => (typeof cents === 'number' ? dollarsCents(cents) || undefined : undefined);
const longDate = (v: unknown): string | undefined => {
  if (typeof v !== 'string' || !v) return undefined;
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v}T12:00:00Z` : v);
  return Number.isNaN(d.getTime()) ? undefined : d.toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric', timeZone: /^\d{4}-\d{2}-\d{2}$/.test(v) ? 'UTC' : 'America/Toronto' });
};
const today = (): string => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Toronto' });
/** A day we ask them to do something by: never one that is already over. */
const deadline = (v: unknown): string | undefined => (typeof v === 'string' && (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v < today() : Date.parse(v) <= Date.now()) ? undefined : longDate(v));
const METHOD: Record<string, string> = { card: 'Card', etransfer: 'e-Transfer', cheque: 'Cheque', cash: 'Cash', bank: 'Bank transfer', gift_card: 'Gift card', other: 'Another way' };
const str = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : typeof v === 'number' ? String(v) : typeof v === 'boolean' ? (v ? 'yes' : 'no') : undefined);

/** The words the templates read, from the facts the database gave. */
export function noticeVars(n: Pick<Due, 'code' | 'audience' | 'vars'>, origin: string): Record<string, string | undefined> {
  const v = n.vars;
  return {
    name: str(v.name), number: str(v.number), area: str(v.area), slot_type: str(v.slot_type), run_date: longDate(v.run_date), artwork_due: deadline(v.artwork_due), own_prints: str(v.own_prints),
    quote: money(v.quote_cents), tax: money(v.tax_cents), total: money(v.total_cents), expires: deadline(v.quote_expires_at), note: n.code === 'advertiser_quote_ready' ? str(v.quote_note) : n.code === 'advertiser_proof_ready' ? str(v.proof_note) : str(v.note),
    paid: n.audience === 'staff' || 'paid_cents' in v ? (money(v.paid_cents) ?? str(v.paid)) : str(v.paid), refund: money(v.refund_cents), card: str(v.card_last4), gift: str(v.gift),
    error: str(v.error), reason: str(v.reason), approved: str(v.approved), review_url: n.code === 'advertiser_run_done' && str(v.token) ? `${origin}/review/${str(v.token)}` : str(v.review_url),
    proof_url: n.code === 'advertiser_run_done' && str(v.token) ? `${origin}/my-request/${str(v.token)}#delivery` : undefined,
    begun: str(v.begun), again: str(v.again), until: deadline(v.until), doors: typeof v.quantity === 'number' ? v.quantity.toLocaleString('en-CA') : undefined,
    what: str(v.what), new_run_date: longDate(v.new_run_date), old_run_date: longDate(v.old_run_date), answer: str(v.answer), balance: money(v.balance_cents), method: METHOD[str(v.method) ?? ''] ?? str(v.method),
    was_paid: str(v.was_paid), kind: str(v.kind), both: str(v.both), new_paid: money(v.new_cents), to_number: str(v.to_number), to_balance: money(v.to_balance_cents), to_booked: str(v.to_booked), booked: str(v.booked), closed: str(v.closed), quoted: str(v.quoted), can_pay: str(v.can_pay),
    code: str(v.code), prize: str(v.prize), ends: longDate(v.ends_at), original: str(v.original), credit: money(v.credit_cents), old_total: money(v.old_total_cents), new_total: money(v.new_total_cents), due: deadline(v.due_on), extra: str(v.extra),
    slug: str(v.slug), enquirer: str(v.enquirer), enquirer_email: str(v.enquirer_email), enquirer_phone: str(v.enquirer_phone), scans: str(v.scans), visitors: str(v.visitors), enquiries: str(v.enquiries), calls: str(v.calls),
    days: str(v.days), per_scan: money(v.per_scan_cents), manage_url: `${origin}/my-request/${str(v.token) ?? ''}#results`,
    tip: str(v.tip), tip_url: v.can_tip === true && str(v.token) ? `${origin}/my-request/${str(v.token)}#tip` : undefined,
    url: n.audience === 'staff' ? `${origin}/staff/bookings/${str(v.booking_id) ?? ''}`
      : `${origin}/my-request/${str(v.token) ?? ''}`
  };
}

/** Where a notice's button leads when it is not the booking's own page. */
export function noticeUrl(code: string, v: Record<string, string | undefined>, origin: string): string | undefined {
  if (code === 'advertiser_run_done' || code === 'advertiser_cancellation_confirmed' || code === 'advertiser_request_declined' || code === 'advertiser_quote_withdrawn') return `${origin}/request`;
  if (code === 'advertiser_change_proposed') return `${v.url}#offer`;
  if (code === 'advertiser_request_needs_info') return `${v.url}#question`;
  if (code === 'advertiser_quote_unfinished' || code === 'advertiser_etransfer_not_found' || (code === 'advertiser_payment_corrected' && v.can_pay === 'yes')) return `${v.url}#pay`;
  if (code === 'advertiser_landing_live') return `${origin}/c/${v.slug ?? ''}`;
  if (/^advertiser_(landing|results)_/.test(code)) return v.manage_url;
  if (/^advertiser_problem_/.test(code)) return `${v.url}#problem`;
  if (code === 'staff_problem_reported') return `${origin}/staff/incidents`;
  if (code === 'account_joined') return `${origin}/account`;
  if (code === 'staff_approval_needed') return `${origin}/staff/approvals`;
  if (code === 'advertiser_birthday_credit') return `${origin}/account#rewards`;
  if (code === 'advertiser_terms_signed') return `${origin}/account#documents`;
  if (code === 'advertiser_game_code' || code === 'advertiser_game_code_reminder' || code === 'advertiser_promo_last_day') return `${origin}/request?promo=${encodeURIComponent(v.code ?? '')}`;
  return undefined;
}

/** The run day of a slot in the advertiser's calendar: the booking puts it there, a new date moves it, a cancellation takes it away. */
const RUN_OFF = new Set(['advertiser_booking_cancelled_by_us', 'advertiser_cancellation_confirmed']);
export function runEvent(n: Pick<Due, 'code' | 'audience' | 'vars'>): CalendarEvent | null {
  const v = n.vars, day = str(v.run_date), id = str(v.booking_id);
  return n.audience === 'advertiser' && id && day ? { key: `run:${id}`, starts: day, ends: day, title: `Your ads go out${v.area ? ` in ${str(v.area)}` : ''}`, about: `Slot ${str(v.number) ?? ''}. Everything about it:`, off: RUN_OFF.has(n.code), update_only: n.code !== 'advertiser_booking_confirmed' } : null;
}

export async function sendNotices(): Promise<{ sent: number; texts: number }> {
  // the advertiser's choices first: a topic switched off is closed, a digest is held (locked and urgent notices go on)
  await rpc('notice_gate');
  const due = await rpc<Due[]>('notices_due', { p_limit: 50 });
  if (!due.length) return { sent: 0, texts: 0 };
  const site = await siteData();
  const origin = setting(site, 'site_origin');
  const brand = emailSite(site);
  const done: Array<{ id: string; text: string | null }> = [];
  let failed = 0;
  for (const n of due) {
    try { done.push({ id: n.id, text: await tell(n, origin, brand, site) }); }
    catch (e) { failed += 1; console.error(`notice ${n.id} (${n.code}) failed: ${e instanceof Error ? e.name : 'error'}`); }   // the others still go
  }
  if (done.length) await rpc('notices_sent', { p: done });
  if (failed) throw new Error(`${failed} of ${due.length} notices were not queued`);
  return { sent: done.length, texts: done.filter((d) => d.text).length };
}

/** Queues the email of one notice and gives back the words of its text, or null when it has none. */
async function tell(n: Due, origin: string, brand: ReturnType<typeof emailSite>, site: SiteData): Promise<string | null> {
  // written by the database as a whole email, in the same step as what it is about (0189)
  if (n.audience === 'distributor') { await mailFrom([n.vars.mail]); return null; }
  if (!isEmailCode(n.code)) return null;
  const base = noticeVars(n, origin);
  const vars = { ...base, url: noticeUrl(n.code, base, origin) ?? base.url };
  if (n.to) {
    const prefs = n.audience === 'advertiser' ? await rpc<string | null>('notify_token', { p_audience: 'advertiser', p_email: n.to }) : null;
    const mail = buildEmail(n.code, vars, prefs ? { ...brand, prefsUrl: `${origin}/notifications/${prefs}` } : brand);
    await rpc('email_queue', { p_to: n.to, p_code: n.code, p_subject: mail.subject, p_html: mail.html, p_text: mail.text, p_category: mail.category, p_dedupe: `notice:${n.id}`, p_files: await calendarFile(runEvent(n), n.to, `notice:${n.id}`, base.url!, site) });
    // two accounts that were joined: the other address that signs in reads it too
    const also = n.code === 'account_joined' ? str(n.vars.also_to) : undefined;
    if (also) await rpc('email_queue', { p_to: also, p_code: n.code, p_subject: mail.subject, p_html: mail.html, p_text: mail.text, p_category: mail.category, p_dedupe: `notice:${n.id}:2` });
  }
  return n.urgent && n.phone ? URGENT_TEXT[n.code]?.(vars) ?? null : null;
}
