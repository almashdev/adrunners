import 'server-only';
import { isEmailCode } from '@/emails/catalogue';
import { dollarsCents } from '@/lib/money';
import { ownAddress, setting } from '@/lib/site-types';
import { callTime } from '@/lib/clock';
import { monthWords } from '@/features/partner/copy';
import type { CalendarEvent } from './calendar';
import { longDate, queue } from './capture';
import { siteData } from './site';

// Emails a staff action asks for (0055, 0056): the database returns the facts and a dedupe key, never the words; they
// are written here in AdRunners' look and queued in the outbox. A private link token arrives only in this reply (the
// database keeps its hash) and becomes the link in the email.
export interface Mail { code: string; to: string; dedupe: string; vars: Record<string, unknown>; /** what it puts in their calendar, changes or takes away (0194) */ event?: CalendarEvent | null }
const METHOD: Record<string, string> = { card: 'Card', cash: 'Cash', etransfer: 'e-Transfer', cheque: 'Cheque', bank: 'Bank transfer', other: 'Another way' };
const str = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : typeof v === 'number' ? String(v) : undefined);
const isMail = (m: unknown): m is Mail => !!m && typeof m === 'object' && typeof (m as Mail).code === 'string' && typeof (m as Mail).to === 'string' && typeof (m as Mail).dedupe === 'string';

/** `own` is the address for a link people share (null while it is being set up: the link is left out). The words the partner, distributor and printer templates read, from the facts the database gave. */
export function mailVars(m: Pick<Mail, 'code' | 'vars'>, origin: string, own: string | null = origin): Record<string, string | undefined> {
  const v = m.vars, token = str(v.token), code = str(v.code), day = (k: string) => (str(v[k]) && /^\d{4}-\d{2}-\d{2}$/.test(String(v[k])) ? longDate(String(v[k])) : undefined);
  const cents = (k: string) => (typeof v[k] === 'number' ? dollarsCents(v[k]) : undefined);
  const path = str(v.path), page = path?.startsWith('/') ? `${origin}${path}` : token ? `${origin}${m.code.startsWith('printer_') ? '/print-job/' : (m.code.startsWith('distributor_route_') || m.code === 'distributor_first_live') ? '/my-routes/' : m.code.startsWith('distributor_') ? '/my-statement/' : '/my-partner/'}${token}${m.code.startsWith('distributor_document_') ? '#documents' : m.code === 'distributor_statement_ready' ? `?month=${String(v.month).slice(0, 7)}#monthly` : ''}` : undefined;
  return {
    name: str(v.name), business: str(v.business), items: str(v.items), code, message: str(v.message), rate: str(v.rate), reason: str(v.reason), action: str(v.action), why: str(v.why), time: str(v.time),
    amount: typeof v.amount_cents === 'number' ? dollarsCents(v.amount_cents) : undefined, paid_on: day('paid_on'), method: METHOD[str(v.method) ?? ''],
    first_drop_on: day('first_drop_on'), last_drop_on: day('last_drop_on'), drops: v.drops === 0 ? undefined : str(v.drops), tips: typeof v.tips_cents === 'number' && v.tips_cents !== 0 ? dollarsCents(v.tips_cents) : undefined, doors: typeof v.doors === 'number' ? v.doors.toLocaleString('en-CA') : str(v.doors),
    number: str(v.number), title: str(v.title), what: str(v.what), answer: str(v.answer), due_on: day('due_on'), files: str(v.files), total: typeof v.total === 'number' ? v.total.toLocaleString('en-CA') : str(v.total),
    old_rate: cents('old_cents'), new_rate: cents('new_cents'), from_on: day('from_on'), stays: str(v.stays), waiting: str(v.waiting), next: str(v.next),
    month: m.code === 'distributor_statement_ready' ? monthWords(String(v.month)) : undefined, earned: cents('earned_cents'), paid: cents('paid_cents'), open: cents('closing_cents'),
    when: str(v.starts_at) ? callTime(String(v.starts_at)) : undefined, phone_end: str(v.phone_end), by_us: str(v.by_us), deliver: str(v.deliver), who: str(v.who),
    from: str(v.from), to_name: str(v.to_name), balance: cents('balance_cents'),
    route: str(v.route), hood: str(v.hood), area: str(v.area), due: str(v.due_from) ? (v.due_from === v.due_to ? day('due_from') : `${day('due_from')} to ${day('due_to')}`) : undefined,
    link: code && own ? `${own}/r/${code}` : undefined, url: page ?? `${origin}/partners`
  };
}

/** Queues each email a write returned. A failure is logged by code and reported, never thrown: the write stands. */
export async function sendMail(list: unknown): Promise<boolean> {
  if (!Array.isArray(list) || !list.length) return true;
  try {
    const site = await siteData();
    const origin = setting(site, 'site_origin');
    for (const m of list) if (isMail(m) && isEmailCode(m.code)) await queue(m.code, m.to, mailVars(m, origin, ownAddress(site)), site, m.dedupe, m.event);
    return true;
  } catch (e) {
    console.error(`mail queue failed: ${(e as Error).name}`);
    return false;
  }
}

/** The same for a scheduled job: nobody is there to read a false, so the job fails and the Admins hear of it. */
export async function mailFrom(list: unknown): Promise<void> {
  if (!(await sendMail(list))) throw new Error('The emails of this job were not queued');
}
