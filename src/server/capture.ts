import 'server-only';
import { addressKey, LIMITS } from '@almash/kit/security';
import { cleanLead, pageField } from '@almash/kit/track';
import { readPageRef } from '@almash/kit/personal-page/model';
import { buildEmail, CATALOGUE, type EmailCode } from '@/emails/catalogue';
import { env } from '@/lib/env';
import { estimate, rateCard, type EstimateConfig, type EstimateTab } from '@/lib/pricing';
import { emailSite, setting, type SiteData } from '@/lib/site-types';
import { rpc, Refusal } from './db';
import { isPerson } from './person';
import { calendarFile, type CalendarEvent } from './calendar';
import { clientIp, crossSite, json, readJson } from './request';
import { siteDataFresh } from './site';

// Every public form posts here (contact, estimate, slot request, the lead form on search pages). Order: same-site
// check, size cap, honeypot, bot check, rate limit, clean the input, price it again on the server, then one database
// call that holds the rules (app.capture). The emails are queued in the outbox in AdRunners' own branding.

const KINDS = new Set(['contact', 'estimate', 'slot_request', 'place_lead', 'partner_signup']);
const PARTNER_KINDS = new Set(['print_shop', 'agency', 'association', 'business', 'other']);
const TABS = new Set<EstimateTab>(['Printing', 'Distribution', 'Bundle Both']);
const s = (v: unknown, max: number): string | undefined => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);
const money = (dollars: number) => `$${dollars.toLocaleString('en-CA')}`;
export const longDate = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });

/** The estimate configuration as the server accepts it: known keys, known choices, nothing else. */
export function cleanConfig(raw: unknown, site: SiteData): EstimateConfig | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (!TABS.has(r.tab as EstimateTab)) return null;
  const card = rateCard(site);
  const pick = (v: unknown, among: Record<string, number>) => (typeof v === 'string' && v in among ? v : undefined);
  const areas = Array.isArray(r.areas) ? r.areas.filter((a): a is string => typeof a === 'string' && a in card.area_mult).slice(0, 20) : [];
  return {
    tab: r.tab as EstimateTab, size: pick(r.size, card.print_base), color: pick(r.color, card.color_mult), sides: pick(r.sides, card.sides_mult), paper: pick(r.paper, card.paper_add),
    printQuantity: Number.isFinite(Number(r.printQuantity)) ? Number(r.printQuantity) : undefined, areas,
    distQuantity: Number.isFinite(Number(r.distQuantity)) ? Number(r.distQuantity) : undefined, frequency: pick(r.frequency, card.freq_mult)
  };
}

/** The advertiser's own link to their email choices, for the foot of the email; none for account security, partner and staff emails. */
export async function prefsLink(code: EmailCode, to: string, origin: string): Promise<string | undefined> {
  if (CATALOGUE[code].to !== 'advertiser' && code !== 'advertiser_terms_updated') return undefined;
  const t = await rpc<string | null>('notify_token', { p_audience: 'advertiser', p_email: to }).catch(() => null);
  return t ? `${origin}/notifications/${t}` : undefined;
}
export async function queue(code: EmailCode, to: string, vars: Record<string, string | undefined>, site: SiteData, dedupe: string, event?: CalendarEvent | null) {
  const mail = buildEmail(code, vars, emailSite(site, await prefsLink(code, to, setting(site, 'site_origin'))));
  await rpc('email_queue', { p_to: to, p_code: code, p_subject: mail.subject, p_html: mail.html, p_text: mail.text, p_category: mail.category, p_dedupe: dedupe, p_files: await calendarFile(event, to, dedupe, vars.url ?? setting(site, 'site_origin'), site) });
}

interface Captured { lead_id: string; booking_id: string | null; number: string | null; token: string | null; repeat: boolean; wants?: string | null; junk?: boolean }

export async function captureForm(req: Request): Promise<Response> {
  if (crossSite(req)) return json({ ok: false, message: 'This form was sent from another website, so it was not accepted. Open the site and try again.' }, 403);
  const body = await readJson(req);
  if (!body || !KINDS.has(String(body.kind))) return json({ ok: false, message: 'The form could not be read. Reload the page and try again.' }, 400);
  // A filled honeypot is a bot: answer as if it worked and record nothing.
  if (s(body.website, 200)) return json({ ok: true });
  const ip = clientIp(req);
  if (!(await isPerson(req.headers, s(body.turnstile, 2048)))) {
    return json({ ok: false, message: 'We could not confirm you are a person. Tick the check again and send once more.' }, 400);
  }
  // the limit fails closed: when the check cannot run, the form is refused rather than left open
  const key = await addressKey(ip, env.visitorSalt);
  if (key && (await rpc<boolean>('rate_check', { p_key: `capture:${key}`, p_max: LIMITS.visitorWrite.limit, p_window: LIMITS.visitorWrite.window }).catch(() => false)) === false) {
    return json({ ok: false, message: 'That is a lot of requests in a short time. Wait a little and try again, or email us.' }, 429);
  }
  // the staff page this visitor came through (0088): the cookie, never the form
  return captureBody({ ...body, page_ref: readPageRef(req.headers.get('cookie')) }, key);
}

/** The rest of a public form, after the caller's own guards (same-site and bot check on the web, the app's limits in
 *  src/server/mobile/account.ts): clean the input, price it again, one database call, queue the emails. */
export async function captureBody(body: Record<string, unknown>, key: string | null): Promise<Response> {
  if (!KINDS.has(String(body.kind))) return json({ ok: false, message: 'The form could not be read. Reload the page and try again.' }, 400);
  const name = s(body.name, 120);
  if (!name) return json({ ok: false, field: 'name', message: 'Add your name.' }, 422);
  const lead = cleanLead({ name, email: body.email, phone: body.phone, message: body.message, consent_marketing: body.consent_marketing === true });
  if (!lead.ok) return json({ ok: false, field: lead.field, message: lead.message }, 422);

  const site = await siteDataFresh();
  const kind = String(body.kind);
  if (kind === 'partner_signup') return partnerSignup(body, name, lead.lead.email, lead.lead.phone, site);
  const config = cleanConfig(body.config, site);
  const est = config ? estimate(rateCard(site), config) : null;
  const areaSlug = s(body.area, 60) ?? (config?.areas?.length === 1 ? site.areas.find((a) => a.name === config.areas![0])?.slug : undefined);
  const quantity = Number(body.quantity) || config?.distQuantity || config?.printQuantity;
  try {
    const out = await rpc<Captured>('capture', { p: {
      kind, name, business_name: s(body.business_name, 160), email: lead.lead.email, phone: lead.lead.phone, message: lead.lead.message,
      service: s(body.service, 120) ?? (config ? config.tab : undefined), area: areaSlug, slot_type: s(body.slot_type, 30), industry: s(body.industry, 40), run_id: s(body.run_id, 36),
      quantity: quantity ? String(Math.round(quantity)) : undefined, config: config ? { ...config, ...est } : {}, estimate_cents: est ? String(est.total * 100) : undefined,
      months: s(body.months, 2), promo: s(body.promo, 24), referral: s(body.referral, 12), page_ref: s(body.page_ref, 30), landing_page: body.landing_page === true, hold: s(body.hold, 64), consent_marketing: lead.lead.consent_marketing, path: pageField(body.path, 500), visitor: key ?? undefined, source: 'website',
      form_data: { service: s(body.service, 120), areas: config?.areas }
    } });
    if (!out.repeat) {
      const origin = setting(site, 'site_origin');
      const area = site.areas.find((a) => a.slug === areaSlug);
      const run = area?.runs.find((r) => r.id === body.run_id);
      const vars = {
        name, number: out.number ?? undefined, area: area?.name, run_date: run ? longDate(run.run_date) : undefined,
        slot_type: site.slot_types.find((t) => t.id === (s(body.slot_type, 30) ?? 'door_hanger'))?.name,
        industry: site.industries.find((i) => i.id === body.industry)?.name, estimate: est ? money(est.total) : undefined, reply_promise: setting(site, 'reply_promise')
      };
      const staffTo = await rpc<string>('setting_text', { p_key: 'staff_alert_email' });
      if (out.junk) return json({ ok: true, number: null, token: null });   // kept under Spam: no email to anybody
      // the link to pick a time for a call; none while no hours are set
      const call = lead.lead.email && !out.booking_id ? await rpc<string | null>('call_link', { p_lead: out.lead_id }).catch(() => null) : null, call_url = call ? `${origin}/call/${call}` : undefined;
      if (out.wants === 'deliver') {
        if (lead.lead.email) await queue('distributor_application_received', lead.lead.email, { name, url: `${origin}/deliver`, call_url }, site, `deliver:${out.lead_id}`);
      } else if (out.booking_id) {
        if (lead.lead.email) await queue('advertiser_request_received', lead.lead.email, { ...vars, url: `${origin}/my-request/${out.token}` }, site, `req:${out.booking_id}`);
        if (staffTo) await queue('staff_slot_request_new', staffTo, { ...vars, url: `${origin}/staff/bookings/${out.booking_id}` }, site, `staffreq:${out.booking_id}`);
      } else {
        if (lead.lead.email) await queue('advertiser_enquiry_received', lead.lead.email, { ...vars, call_url }, site, `enq:${out.lead_id}`);
        if (staffTo) await queue('staff_lead_new', staffTo, { url: `${origin}/staff/leads` }, site, `stafflead:${out.lead_id}`);
      }
    }
    return json({ ok: true, number: out.number, token: out.token });
  } catch (e) {
    if (e instanceof Refusal) return json({ ok: false, message: e.message }, 409);
    return json({ ok: false, message: 'We could not save that just now. Try again in a moment, or email us.' }, 503);
  }
}

/** The referral program's sign-up (/partners, 0055): a pending partner and a To-do; nothing earns until an Admin approves. */
async function partnerSignup(body: Record<string, unknown>, name: string, email: string | null | undefined, phone: string | null | undefined, site: SiteData): Promise<Response> {
  const business = s(body.business_name, 120);
  if (!business) return json({ ok: false, field: 'business_name', message: 'Add your business name.' }, 422);
  if (!email) return json({ ok: false, field: 'email', message: 'Add your email, so we can send your link.' }, 422);
  const kind = s(body.partner_kind, 20);
  if (!kind || !PARTNER_KINDS.has(kind)) return json({ ok: false, field: 'partner_kind', message: 'Pick what kind of business you are.' }, 422);
  try {
    const out = await rpc<{ repeat: boolean; id?: string }>('referral_partner_signup', { p: { kind, business_name: business, contact_name: name, email, phone, city: s(body.city, 80), note: s(body.message, 1000) } });
    if (!out.repeat && out.id) {
      const origin = setting(site, 'site_origin');
      await queue('partner_signup_received', email, { name, business }, site, `refsign:${out.id}`);
      const staffTo = await rpc<string>('setting_text', { p_key: 'staff_alert_email' });
      if (staffTo) await queue('staff_partner_signup', staffTo, { business, url: `${origin}/staff/referral-partners/${out.id}` }, site, `staffrefsign:${out.id}`);
    }
    return json({ ok: true });
  } catch (e) {
    if (e instanceof Refusal) return json({ ok: false, message: e.message }, 409);
    return json({ ok: false, message: 'We could not save that just now. Try again in a moment, or email us.' }, 503);
  }
}
