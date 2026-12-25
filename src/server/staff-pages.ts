import 'server-only';
import { createHmac } from 'node:crypto';
import { resolveTxt } from 'node:dns/promises';
import { addressKey, checkUpload, verifyTurnstile } from '@almash/kit/security';
import { checkPageDomains } from '@almash/kit/personal-page/domains';
import { HANDLE_RE, type PersonalPageData } from '@almash/kit/personal-page/model';
import { planCharge, renewDue, startPlanPurchase } from '@almash/kit/plans/run';
import { storage } from '@/integrations/storage';
import { payDb, payments, paymentsReady } from '@/integrations/payments';
import { CARDS_OFF, pageChoices, type MyPage } from '@/features/staff-pages/model';
import type { EmailCode } from '@/emails/catalogue';
import { env } from '@/lib/env';
import { dollarsCents } from '@/lib/money';
import { setting } from '@/lib/site-types';
import { queue } from './capture';
import { Refusal, rpc } from './db';
import { constantTimeEqual } from './request';
import { siteData, siteDataFresh } from './site';
import { door, type DoorStaff } from './staff';

// Staff pages and their plans (REQ-115, 0086), for the website, the staff portal and the phone app. The rules are in the
// database (app.page_*, app.plan_*); the session is the subject, so no call names another person's page.

export interface Done { ok: boolean; message: string }
const said = (e: unknown, fallback: string): Done => ({ ok: false, message: e instanceof Refusal ? e.message : fallback });
const RETRY = 'That did not save. Try again in a moment.';

// ---------------------------------------------------------------- the public page
export const staffPage = (handle: string): Promise<PersonalPageData | null> => (HANDLE_RE.test(handle) ? rpc<PersonalPageData | null>('page_public', { p: { handle } }) : Promise.resolve(null));
export const photoFile = (key: string | null): string | null => key?.split('/').pop() ?? null;
export const photoPath = (p: { handle: string; photo_key: string | null }): string | null => (p.photo_key ? `/p/${p.handle}/photo/${photoFile(p.photo_key)}` : null);
export interface LivePage { handle: string; name: string; headline: string | null; updated_at: string; domain: string | null }
export const livePages = (): Promise<LivePage[]> => rpc<LivePage[]>('page_live_paths');

async function photo(key: string | null, cache: string): Promise<Response> {
  const store = key ? await storage() : null, got = key && store ? await store.get(key) : null;
  if (!got) return new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });
  return new Response(got.body as BodyInit, { headers: { 'content-type': 'image/jpeg', 'content-length': String(got.body.length), 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox", 'cache-control': cache } });
}
/** The photo of a live page, by its own name only. */
export async function publicPhoto(handle: string, file: string): Promise<Response> {
  const p = await staffPage(handle).catch(() => null);
  return photo(p && photoFile(p.photo_key) === file ? p.photo_key : null, 'public, max-age=3600');
}
/** The person's own photo, before the page is live too. */
export const myPhoto = async (staff: DoorStaff): Promise<Response> => photo((await door<MyPage>(staff, 'staff_read', 'my_page')).mine.page?.photo_key ?? null, 'private, no-store');

/** On a person's own domain the bot check of this site cannot run (its key names this site only). The form carries the time it was
 *  drawn, signed: it is sent back between 3 seconds and 12 hours later, on top of the hidden field and the limit per address. */
const stamp = (handle: string, at: string) => createHmac('sha256', env.linkSecret).update(`page-form|${handle}|${at}`).digest('hex').slice(0, 40);
export const formStamp = (handle: string, now = Date.now()): string => `${now}.${stamp(handle, String(now))}`;
export function stampOk(handle: string, v: string, now = Date.now()): boolean {
  const [at = '', sig = ''] = v.split('.');
  return /^\d{13}$/.test(at) && constantTimeEqual(sig, stamp(handle, at)) && now - Number(at) >= 3000 && now - Number(at) <= 12 * 3600_000;
}

export interface PageMessage { handle: string; name: string; email: string; phone: string; message: string }
export type BotCheck = { by: 'turnstile'; token: string } | { by: 'stamp'; value: string } | { by: 'app' };
/** A message from a page's form: a lead of that person, with the emails every enquiry sends, and one to the person. */
export async function sendPageMessage(m: PageMessage, bot: BotCheck, ip: string): Promise<Done> {
  const human = bot.by === 'app' ? true : bot.by === 'stamp' ? stampOk(m.handle, bot.value)
    : await verifyTurnstile({ secret: env.turnstileSecret, token: bot.token || undefined, ip: ip === 'unknown' ? null : ip, allowMissingSecret: !env.isProduction });
  if (!human) return { ok: false, message: 'We could not confirm you are a person. Wait a few seconds and send once more.' };
  const key = await addressKey(ip, env.visitorSalt);
  if (!key) return { ok: false, message: RETRY };
  try {
    const out = await rpc<{ lead_id: string }>('page_lead', { p: { ...m, visitor: key, rate_key: key } });
    const [site, owner] = await Promise.all([siteDataFresh(), rpc<{ email: string } | null>('page_lead_to', { p_lead: out.lead_id })]);
    const url = `${setting(site, 'site_origin')}/staff/leads?lead=${out.lead_id}`;
    if (m.email.trim()) await queue('advertiser_enquiry_received', m.email.trim(), { name: m.name, reply_promise: setting(site, 'reply_promise') }, site, `enq:${out.lead_id}`);
    if (owner) await queue('staff_page_message', owner.email, { url }, site, `pagelead:${out.lead_id}`);
    return { ok: true, message: '' };
  } catch (e) { return said(e, 'We could not send that just now. Try again in a moment.'); }
}

// ---------------------------------------------------------------- the person's own page and plan
export const myPage = (staff: DoorStaff): Promise<MyPage> => door<MyPage>(staff, 'staff_read', 'my_page');
export const PHOTO_MAX = 8 * 1024 * 1024;
export interface PageForm { name: string; handle: string; headline: string; bio: string; items: string[] }

/** Drawn again as a 640 px square JPEG, so nothing of the original file (its place, its time) stays in it. */
async function square(bytes: Uint8Array): Promise<Uint8Array | null> {
  try {
    const { default: sharp } = await import('sharp');
    return new Uint8Array(await sharp(bytes, { limitInputPixels: 50_000_000, sequentialRead: true, failOn: 'error' }).timeout({ seconds: 20 }).rotate().resize(640, 640, { fit: 'cover', position: 'attention' }).flatten({ background: '#ffffff' }).jpeg({ quality: 82 }).toBuffer());
  } catch { return null; }
}
/** Save the page. `photo`: a new file, null takes the photo away, undefined keeps it. */
export async function savePage(staff: DoorStaff, f: PageForm, file?: File | null): Promise<Done> {
  const store = file !== undefined ? await storage() : null;
  let key: string | null = null;
  if (file) {
    if (!store) return { ok: false, message: 'Photo upload is not available right now. Save the page without a photo.' };
    if (file.size > PHOTO_MAX) return { ok: false, message: 'The photo is larger than 8 MB. Pick a smaller one.' };
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!checkUpload(bytes, { kind: 'image', maxBytes: PHOTO_MAX }).ok) return { ok: false, message: 'Pick a JPG or PNG photo.' };
    const pic = await square(bytes);
    if (!pic) return { ok: false, message: 'The photo could not be read. Pick another one.' };
    key = `pages/${staff.id}/${crypto.randomUUID()}.jpg`;
    await store.put(key, pic, 'image/jpeg');
  }
  try {
    const out = await door<MyPage>(staff, 'staff_do', 'page_save', { ...f, ...(file !== undefined ? { photo_key: key } : {}) });
    if (out.replaced && store) await store.delete(out.replaced).catch(() => undefined);
    return { ok: true, message: 'Saved.' };
  } catch (e) { if (key && store) await store.delete(key).catch(() => undefined); return said(e, RETRY); }
}

/** A new photo, or null to take it off; the rest of the page stays. */
export async function setPhoto(staff: DoorStaff, file: File | null): Promise<Done> {
  const g = (await myPage(staff)).mine.page;
  if (!g) return { ok: false, message: 'Save your page first.' };
  const now = new Set(pageChoices(await siteDataFresh()).map((c) => c.id));
  const r = await savePage(staff, { name: g.name, handle: g.handle, headline: g.headline ?? '', bio: g.bio ?? '', items: g.items.filter((i) => now.has(i)) }, file);
  return r.ok ? { ok: true, message: file ? 'Your photo is on the page.' : 'Photo removed.' } : r;
}

/** One change of the page or the plan. `go` is the pay page of a plan that needs a payment. */
export async function pageAct(staff: DoorStaff, act: string, p: { domain?: string; plan?: string }): Promise<Done & { go?: string }> {
  try {
    switch (act) {
      case 'publish': await door(staff, 'staff_do', 'page_publish', { live: true }); return { ok: true, message: 'Your page is live.' };
      case 'unpublish': await door(staff, 'staff_do', 'page_publish', { live: false }); return { ok: true, message: 'Your page is hidden.' };
      case 'domain': await door(staff, 'staff_do', 'page_domain', { domain: (p.domain ?? '').slice(0, 300) }); return { ok: true, message: p.domain?.trim() ? 'Saved. Add the two records below where you bought the domain.' : 'Your own web address is off.' };
      case 'photo_off': return setPhoto(staff, null);
      case 'cancel': await door(staff, 'staff_do', 'page_plan', { do: 'cancel' }); return { ok: true, message: 'Your plan stops at the end of the paid month.' };
      case 'resume': await door(staff, 'staff_do', 'page_plan', { do: 'resume' }); return { ok: true, message: 'Your plan goes on.' };
      case 'choose': case 'pay': {
        const me = await myPage(staff);   // refuses anyone who may not have a page, before any money step
        if (!paymentsReady()) return { ok: false, message: CARDS_OFF };
        const r = await startPlanPurchase(payments().adapter, payDb, { subject: staff.id, plan: p.plan ?? '', party: { id: staff.id, email: me.email, name: me.name }, brand: 'AdRunners' });
        return r.paid ? { ok: true, message: 'Your plan is on.' } : { ok: true, message: '', go: `/pay/${r.token}` };
      }
      default: return { ok: false, message: 'That action is not available.' };
    }
  } catch (e) { return said(e, act === 'choose' || act === 'pay' ? 'Card payments did not answer. Nothing was charged: try again in a moment.' : RETRY); }
}

// ---------------------------------------------------------------- the tick
const longDay = (v: unknown): string | undefined => (typeof v === 'string' ? new Date(v).toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'America/Toronto' }) : undefined);
const MAIL: Record<string, EmailCode> = { started: 'staff_plan_started', renewed: 'staff_plan_renewed', payment_failed: 'staff_plan_payment_failed', last_days: 'staff_plan_last_days', canceling: 'staff_plan_canceling', resumed: 'staff_plan_resumed', granted: 'staff_plan_granted', ended: 'staff_plan_ended' };
interface PlanMail { id: number; kind: string; email: string; name: string | null; plan_name: string; number?: string; amount_cents: number; tax_cents: number; period_end: string | null; grace_until: string | null; error?: string }

/** Renewals, plans that end, and the emails of both. With cards off nothing is charged and nothing is claimed. */
export async function plansTick(): Promise<{ mails: number }> {
  await rpc('page_plans_check');
  await renewDue(payDb, { charge: paymentsReady() ? planCharge(payments().adapter, payDb) : null });
  return sendPlanMails();
}
export async function sendPlanMails(): Promise<{ mails: number }> {
  const due = await rpc<PlanMail[]>('plan_mails_due');
  if (!due.length) return { mails: 0 };
  const site = await siteData(), url = `${setting(site, 'site_origin')}/staff/my-page#plan`;
  for (const m of due) {
    const code = MAIL[m.kind];
    if (code) await queue(code, m.email, { name: m.name ?? '', plan: m.plan_name, number: m.number, amount: dollarsCents(m.amount_cents) || undefined, tax: dollarsCents(m.tax_cents) || undefined, until: longDay(m.period_end), grace: longDay(m.grace_until), error: m.error, url }, site, `plan:${m.id}`);
    await rpc('plan_mails_sent', { p_ids: [m.id] });
  }
  return { mails: due.length };
}
/** The DNS records of own domains (TXT _page-verify.<domain>). */
export const domainsTick = () => checkPageDomains(payDb, resolveTxt);
