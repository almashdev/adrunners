import 'server-only';
import { addressKey, LIMITS } from '@almash/kit/security';
import { buildEmail } from '@/emails/catalogue';
import { env } from '@/lib/env';
import { setting } from '@/lib/site-types';
import { prefsLink } from './capture';
import { rpc } from './db';
import { clientIp, crossSite, json, readJson } from './request';
import { siteData } from './site';

// An unfinished slot request: the form posts the address once it is typed (REQ-022). Nothing is created but one row
// per address; the minute tick sends one reminder after 30 minutes unless a lead from that address arrived.
const s = (v: unknown, max: number): string | undefined => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);

export async function saveDraft(req: Request): Promise<Response> {
  if (crossSite(req)) return json({ ok: false }, 403);
  const body = await readJson(req, 2_000);
  if (!body || s(body.website, 200)) return json({ ok: true });
  const key = await addressKey(clientIp(req), env.visitorSalt);
  if (key && (await rpc<boolean>('rate_check', { p_key: `draft:${key}`, p_max: 10, p_window: LIMITS.visitorWrite.window }).catch(() => false)) === false) return json({ ok: false }, 429);
  await rpc('request_draft_save', { p: { email: s(body.email, 254), name: s(body.name, 120), area: s(body.area, 60), run_id: s(body.run_id, 36), promo: s(body.promo, 24) } }).catch(() => undefined);
  return json({ ok: true });
}

interface Due { id: string; email: string; name: string | null; area: string | null; run_id: string | null; promo: string | null }

/** Tick job: one reminder per due draft, with a link back to the form with the area and run already chosen. */
export async function sendDraftReminders(): Promise<{ sent: number }> {
  const due = await rpc<Due[]>('request_drafts_due');
  if (!due.length) return { sent: 0 };
  const site = await siteData();
  const origin = setting(site, 'site_origin');
  for (const d of due) {
    const q = new URLSearchParams();
    if (d.area) q.set('area', d.area);
    if (d.run_id) q.set('run', d.run_id);
    if (d.promo) q.set('promo', d.promo);
    const area = site.areas.find((a) => a.slug === d.area)?.name;
    const mail = buildEmail('advertiser_continue_request', { name: d.name ?? undefined, area, url: `${origin}/request${q.size ? `?${q}` : ''}` }, { origin, supportEmail: setting(site, 'support_email'), phone: setting(site, 'phone') || undefined, prefsUrl: await prefsLink('advertiser_continue_request', d.email, origin) });
    await rpc('email_queue', { p_to: d.email, p_code: 'advertiser_continue_request', p_subject: mail.subject, p_html: mail.html, p_text: mail.text, p_category: mail.category, p_dedupe: `draft:${d.id}` });
    await rpc('request_draft_sent', { p_id: d.id });
  }
  return { sent: due.length };
}
