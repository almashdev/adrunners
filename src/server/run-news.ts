import 'server-only';
import { addressKey } from '@almash/kit/security';
import { buildEmail } from '@/emails/catalogue';
import { env } from '@/lib/env';
import { emailSite, ownAddress, type SiteData } from '@/lib/site-types';
import { longDate } from './capture';
import { Refusal, rpc } from './db';
import { readRunNews, runNewsPath, unsubscribeUrl } from './links';
import { clientIp } from './request';
import { siteData } from './site';

// New run dates and new areas by email (0214). Nothing is sent before the person presses the button behind our first email.
// Who gets what, and once, is the database's rule; this writes the words.
export interface RunNews { email: string; state: 'asked' | 'on' | 'off'; on: boolean; new_areas: boolean; areas: string[] }
type Done = { ok: boolean; message: string; status?: number };
const GONE = 'That link is not valid any more. Ask again on the site.', LATER = 'That did not save. Try again in a moment.';
const slugs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && /^[a-z0-9-]{1,80}$/.test(x)).slice(0, 100) : []);
const list = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);
const refused = (e: unknown): Done => (e instanceof Refusal ? { ok: false, message: e.message, status: 409 } : { ok: false, message: LATER, status: 503 });

/** The form. The answer is the same for every address, so nobody learns who is on the list. */
export async function askRunNews(req: Request, b: Record<string, unknown>): Promise<Done> {
  const key = await addressKey(clientIp(req), env.visitorSalt);
  if (!key || (await rpc<boolean>('rate_check', { p_key: `run-news:${key}`, p_max: 10, p_window: '1 hour' }).catch(() => false)) !== true) return { ok: false, message: 'That is a lot of tries in a short time. Wait a little and try again.', status: 429 };
  try {
    const areas = slugs(b.areas), n = await rpc<{ id: string; email: string } | null>('run_news_ask', { p: { email: typeof b.email === 'string' ? b.email.slice(0, 254) : '', areas, new_areas: b.new_areas === true } });
    if (n) {
      const site = await siteData(), own = ownAddress(site)!, names = site.areas.filter((a) => areas.includes(a.slug)).map((a) => a.name);
      const mail = buildEmail('advertiser_run_news_confirm', { areas: list([...names, ...(b.new_areas === true ? ['new areas'] : [])]), url: `${own}${runNewsPath(n.id)}` }, emailSite(site));
      await rpc('email_queue', { p_to: n.email, p_code: 'advertiser_run_news_confirm', p_subject: mail.subject, p_html: mail.html, p_text: mail.text, p_category: mail.category, p_dedupe: `run-news-ask:${n.id}:${Date.now()}` });
    }
    return { ok: true, message: 'Check your email. Press the button in it, and you hear about new dates.' };
  } catch (e) { return refused(e); }
}
export async function runNewsPage(key: string): Promise<RunNews | null> {
  const id = readRunNews(key);
  return id ? rpc<RunNews | null>('run_news_view', { p_id: id }) : null;
}
export async function setRunNews(key: string, b: Record<string, unknown>): Promise<Done> {
  const id = readRunNews(key), what = b.what === 'stop' ? 'stop' : 'save';
  if (!id) return { ok: false, message: GONE, status: 404 };
  try { await rpc('run_news_set', { p_id: id, p: { what, areas: slugs(b.areas), new_areas: b.new_areas === true } }); return { ok: true, message: what === 'stop' ? 'Done. We send you no more emails about new dates.' : 'Saved. We email you when something new opens.' }; }
  catch (e) { return refused(e); }
}

interface Due { id: string; email: string; subjects: string[]; runs: Array<{ area: string; slug: string; run_id: string; run_date: string; open: number }>; areas: Array<{ area: string; slug: string }> }
/** The words of one email: every new run and area of one person together. */
export function runNewsVars(d: Pick<Due, 'runs' | 'areas'>, own: string): { title: string; runs?: string; areas?: string; url: string } {
  const places = [...new Set(d.runs.map((r) => r.area))], names = d.areas.map((a) => a.area), one = d.runs.length === 1 ? d.runs[0]! : null, where = places.length ? places : names;
  return { title: `${places.length ? (one ? 'New run date in' : 'New run dates in') : 'Now also in'} ${where.length > 3 ? `${where.length} areas` : list(where)}`,
    ...(d.runs.length ? { runs: d.runs.map((r) => `${r.area}: ${longDate(r.run_date)}, ${r.open} ${r.open === 1 ? 'place' : 'places'} open`).join('\n') } : {}), ...(names.length ? { areas: list(names) } : {}),
    url: one ? `${own}/request?area=${one.slug}&run=${one.run_id}` : places.length === 1 ? `${own}/request?area=${d.runs[0]!.slug}` : `${own}/areas` };
}
export async function sendRunNews(): Promise<{ queued: number }> {
  const due = await rpc<Due[]>('run_news_due');
  if (!due.length) return { queued: 0 };
  const site: SiteData = await siteData(), own = ownAddress(site);
  if (!own) return { queued: 0 };
  let queued = 0, failed = 0;
  for (const d of due) {
    try {
      const manage = `${own}${runNewsPath(d.id)}`, mail = buildEmail('advertiser_run_news', { ...runNewsVars(d, own), manage }, { ...emailSite(site, manage), unsubscribeUrl: unsubscribeUrl(own, d.email) });
      if (await rpc<boolean>('run_news_queue', { p_id: d.id, p_subjects: d.subjects, p_subject: mail.subject, p_html: mail.html, p_text: mail.text, p_unsubscribe: unsubscribeUrl(own, d.email, '/api/unsubscribe') })) queued += 1;
    } catch (e) { failed += 1; console.error(`run news ${d.id} failed: ${e instanceof Error ? e.name : 'error'}`); }
  }
  if (failed) throw new Error(`${failed} of ${due.length} emails about new dates were not queued`);
  return { queued };
}
