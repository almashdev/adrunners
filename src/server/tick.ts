import { runPush } from './push';
import { runGlance } from './glance';
import 'server-only';
import { type Job, type TickResult } from '@almash/kit/platform';
import { tickWithHeal } from '@almash/kit/heal';
import { adminDigest, type DigestLine } from '@almash/kit/email';
import { buildEmail } from '@/emails/catalogue';
import { SLUG } from '@/lib/env';
import { rpc, rpcRows } from './db';
import { mailFrom, sendMail } from './mail';
import { sendAirwallexPayouts } from '@/integrations/payments';
import { hubComms } from '@/integrations/hub-comms';
import { gscSync, indexNow } from '@/integrations/search';
import { matchEtransfers } from './etransfers';
import { sendDue } from './outbox';
import { sendNotices } from './notices';
import { sendDigests } from './digests';
import { runDocumentJobs } from './documents';
import { dropRemovedFiles } from './files-past';
import { sendProgramTerms } from './program-terms';
import { signDocs } from './sign-docs';
import { siteData, siteDataChanged } from './site';
import { sitemapUrls } from './sitemap';
import { ownAddress, emailSite, setting } from '@/lib/site-types';
import { torontoOffset } from '@/lib/toronto';
import { sendLedgerNotices } from './ledger';
import { sendNotifyDigests } from './choices';
import { sendDraftReminders } from './request-draft';
import { sendGreetings } from './greetings';
import { sendRunNews } from './run-news';
import { runNotes } from './notes';
import { sendOutreach } from './recruit';
import { waitlistTick } from './waitlist';
import { domainsTick, plansTick } from './staff-pages';

// The one minute endpoint (kit platform tick). The server's scheduler calls it every minute with the shared secret.
// Times are Toronto time (src/lib/toronto.ts).

const jobs: Job[] = [
  { name: 'notices', every: 1, run: () => sendNotices() },
  // before the outbox: a greeting held back yesterday is dropped before mail goes out (0140)
  { name: 'greetings', every: 1, run: () => sendGreetings() },
  { name: 'run_news', every: 10, run: () => sendRunNews() },   // new run dates to people who asked and confirmed, off until an Admin switches it on (0214)
  { name: 'recruit', every: 10, run: () => sendOutreach() },   // approved outreach, a few a day, off until an Admin switches it on (0201)
  { name: 'outbox', every: 1, run: () => sendDue() },
  { name: 'bank_receipts', every: 1, run: () => matchEtransfers() },   // the bank's e-Transfer emails and what each one pays (0184)
  { name: 'waitlist', every: 1, run: () => waitlistTick() },
  // staff pages (0088): plan renewals, ends and their emails; the DNS records of own domains
  { name: 'page_plans', every: 5, run: () => plansTick() },
  { name: 'page_domains', every: 5, run: () => domainsTick() },
  { name: 'results', dailyAt: '10:10', run: () => rpc('results_job') },
  { name: 'push', every: 1, run: () => runPush() },
  { name: 'glance', every: 1, run: () => runGlance() },
  { name: 'request_drafts', every: 5, run: () => sendDraftReminders() },
  { name: 'ledger', every: 1, run: () => sendLedgerNotices() },
  { name: 'texts', every: 1, run: () => sendTexts() },
  { name: 'hub_line', every: 15, run: () => syncLine() },
  { name: 'gsc', every: 30, run: () => syncSearchConsole() },
  { name: 'notes', every: 60, run: () => runNotes() },
  { name: 'indexnow', every: 60, run: () => sendIndexNow() },
  { name: 'indexnow_grid', dailyAt: '04:10', run: () => sendIndexNowGrid() },
  { name: 'chat_waits', every: 1, run: () => rpc('chat_waits') },   // a visitor in the chat with no answer (0156)
  { name: 'chat_auto_close', every: 5, run: () => rpc('job_chat_auto_close') },
  { name: 'payouts', every: 5, run: () => sendAirwallexPayouts(sendMail) },
  { name: 'mail_clean', dailyAt: '03:20', run: () => rpc('inbound_mail_clean') },   // emails that belong to nobody are not kept for ever (0179)
  { name: 'runs_plan', dailyAt: '03:10', run: () => rpc('job_runs_plan') },
  { name: 'run_due', dailyAt: '08:00', run: () => rpc('job_run_due') },
  // the start of a run (0134): slots not signed, runs not ready and missing delivery photos open a To do and come back in the day
  { name: 'run_start_watch', every: 5, run: () => rpc('run_start_watch') },
  { name: 'print_late', dailyAt: '08:05', run: () => rpc('job_print_late') },
  // late routes and runs alert Operations once; a distributor hears the day before (0086)
  { name: 'routes', dailyAt: '08:10', run: async () => mailFrom((await rpc<{ mail: unknown }>('job_routes')).mail) },
  // new distributors (0150): the reminders of their steps, and each route nobody has goes to the first choice
  { name: 'distributor_steps', every: 60, run: async () => mailFrom((await rpc<{ mail: unknown }>('distributor_steps_tick')).mail) },
  { name: 'first_distributor', every: 5, run: async () => mailFrom((await rpc<{ mail: unknown }>('first_distributor_run')).mail) },
  { name: 'route_places', dailyAt: '03:35', run: () => rpc('job_route_places_clear') },
  // 0176: a quote not paid, a run that is near, a new run date that waits, a lead nobody took, and what distributors hear
  { name: 'unfinished_quotes', every: 10, run: () => rpc('job_unfinished_quotes') },
  { name: 'call_reminders', every: 5, run: async () => mailFrom((await rpc<{ mail: unknown }>('job_call_reminders')).mail) },   // one, a day before a booked call (0197)
  { name: 'run_soon', dailyAt: '09:05', run: () => rpc('job_run_soon') },
  { name: 'change_offers', every: 15, run: () => rpc('job_change_offers') },
  { name: 'lead_alerts', every: 5, run: () => rpc('lead_alerts') },
  { name: 'distributor_news', every: 30, run: async () => mailFrom((await rpc<{ mail: unknown }>('distributor_news')).mail) },
  { name: 'distributor_documents', dailyAt: '08:20', run: async () => mailFrom((await rpc<{ mail: unknown }>('job_distributor_docs')).mail) },   // documents close to their end date (0200)
  { name: 'distributor_statements', dailyAt: '06:30', run: () => rpc('job_distributor_statements') },   // drafts only: Finance approves each one before it goes out (0209)
  { name: 'expenses', dailyAt: '06:40', run: () => rpc('job_expenses') },   // the subscriptions of the day, and one reminder a month for their receipts (0211)
  { name: 'distributor_week', dailyAt: '08:30', weekdays: [1], run: async () => mailFrom((await rpc<{ mail: unknown }>('job_distributor_week')).mail) },
  { name: 'booking_followups', dailyAt: '09:30', run: () => rpc('job_booking_followups') },
  { name: 'promo_balance', dailyAt: '09:35', run: () => rpc('job_promo_balance') },
  { name: 'notify_digests', every: 10, run: (now) => sendNotifyDigests(now) },
  { name: 'rewards', dailyAt: '08:10', run: () => rpc('rewards_job') },
  { name: 'disputes', dailyAt: '08:15', run: () => rpc('disputes_tick') },
  { name: 'social_plan', dailyAt: '10:00', run: () => rpc('social_job') },
  { name: 'sign_copies', every: 1, run: () => signDocs.copies() },
  { name: 'program_terms', every: 5, run: () => sendProgramTerms() },   // distributors sign the published program terms (0222)
  { name: 'sign_chase', dailyAt: '09:20', run: async () => (ownAddress(await siteData()) ? signDocs.chase() : 0) },   // who has not signed yet; nothing without an address of our own (0227)
  { name: 'files_past', dailyAt: '08:25', run: () => rpc('job_files_past') },   // counts files past their keep-until date; an Admin confirms (0223)
  { name: 'files_removed', every: 15, run: () => dropRemovedFiles() },   // only what an Admin confirmed
  { name: 'sign_files', every: 60, run: () => signDocs.clearFiles() },
  { name: 'sign_check', dailyAt: '03:45', run: () => signDocs.check() },
  { name: 'documents', every: 1, run: async () => runDocumentJobs(setting(await siteData(), 'site_origin')) },
  { name: 'digest_morning', dailyAt: '07:40', run: (now) => sendDigests('morning', now) },
  { name: 'digest_weekly', dailyAt: '07:30', weekdays: [1], run: (now) => sendDigests('weekly', now) },   // one for each role (0206)
  { name: 'digest_eod', dailyAt: '17:40', weekdays: [1, 2, 3, 4, 5], run: (now) => sendDigests('eod', now) },
  { name: 'rate_limit_purge', dailyAt: '03:20', run: () => rpc('rate_limit_purge') },
  { name: 'lens', every: 60, run: () => rpc('lens_housekeeping') },
  { name: 'visitor_purge', dailyAt: '03:30', run: () => rpc('job_visitor_purge') },
  { name: 'mobile_purge', dailyAt: '03:40', run: () => rpc('mobile_purge') },
  { name: 'lead_waves', every: 1, run: () => rpc('lead_waves') },   // a lead goes to the next people, a claim nobody used ends, a rush (0205)
  { name: 'leads_waiting', every: 5, run: () => rpc('leads_waiting') },
  { name: 'lead_follow', every: 5, run: () => rpc('lead_follow') },   // forms left unfinished (0144)
  { name: 'requests_waiting', dailyAt: '09:00', weekdays: [1, 2, 3, 4, 5], run: async (now) => {
    const w = await rpc<{ count: number; oldest_hours: number; to: string | null }>('requests_waiting', { p_hours: 3 });
    if (!w.count || !w.to) return;
    const site = await siteData();
    const origin = setting(site, 'site_origin');
    const mail = buildEmail('staff_request_waiting', { count: String(w.count), oldest: `${w.oldest_hours} hours`, url: `${origin}/staff/bookings` }, emailSite(site));
    await rpc('email_queue', { p_to: w.to, p_code: 'staff_request_waiting', p_subject: mail.subject, p_html: mail.html, p_text: mail.text, p_category: mail.category, p_dedupe: `waiting:${now.toISOString().slice(0, 10)}` });
  } },
  // reference platform release 50 port (0045): crash To dos with no report for 24 hours close; the Admins' daily email from 07:00
  // staff pages that open slowly (0196): once a day one To do for the Admin
  { name: 'slow_pages', every: 60, run: () => rpc('slow_pages_tick') },
  { name: 'crash_sweep', every: 60, run: () => rpc('crash_todos_sweep') },
  { name: 'admin_digest', every: 15, run: () => sendAdminDigests() },
  { name: 'reply_watch', every: 1, run: () => rpc('reply_watch') }
];

/** The Admin's daily email (kit sql/admin-email-quiet.sql.tmpl): one per Admin with lines waiting, from 07:00 Toronto. */
export async function sendAdminDigests(): Promise<number> {
  const due = await rpcRows<{ staff_id: string; email: string; name: string | null; lines: DigestLine[] }>('admin_digest_due');
  if (!due.length) return 0;
  const site = await siteData();
  const origin = setting(site, 'site_origin');
  let failed = 0;
  for (const d of due) {
    const m = adminDigest(d.lines, `${origin}/staff`);
    try {
      const mail = buildEmail('admin_digest', { name: d.name ?? '', count: String(d.lines.reduce((t, l) => t + (l.times ?? 1), 0)), lines: m.items.map((i) => `${i.line}${i.more ? ` (and ${i.more} more like it)` : ''}`).join('\n'), url: `${origin}/staff/settings` },
        emailSite(site));
      await rpc('email_queue', { p_to: d.email, p_code: 'admin_digest', p_subject: mail.subject, p_html: mail.html, p_text: mail.text, p_category: mail.category, p_dedupe: `admin_digest:${d.staff_id}:${Math.max(...m.ids)}` });
      await rpc('admin_digest_sent', { p_staff: d.staff_id, p_ids: m.ids });
    } catch (e) { failed += 1; console.error(`admin digest ${d.staff_id} failed: ${e instanceof Error ? e.name : 'error'}`); }
  }
  if (failed) throw new Error(`${failed} of ${due.length} daily emails to the Admins were not queued`);
  return due.length;
}

/** Texts waiting in the outbox go to the hub's gateway. A text the hub does not take stays queued and is tried again. */
export async function sendTexts(): Promise<{ sent: number; waiting: number }> {
  const found = await rpc<Array<{ id: string; to: string; body: string; kind: string }>>('texts_due', { p_limit: 20 });
  // no web address of our own yet (0112): a text with a link to the old one is not sent
  const own = ownAddress(await siteData()), old = own ? '' : setting(await siteData(), 'site_origin').replace(/^https?:\/\//, '').toLowerCase();
  const due = found.filter((t) => own || !old || !t.body.toLowerCase().includes(old));
  if (!due.length) return { sent: 0, waiting: 0 };
  const hub = await hubComms();
  const out: Array<{ id: string; ok: boolean; provider_id?: string; error?: string; final?: boolean }> = [];
  for (const t of due) { const r = await hub.text(t); out.push(r.ok ? { id: t.id, ok: true, provider_id: r.providerId } : { id: t.id, ok: false, error: r.error, final: r.final }); }
  await rpc('texts_result', { p: out });
  return { sent: out.filter((o) => o.ok).length, waiting: out.filter((o) => !o.ok).length };
}

/** The shared number comes from the hub. No answer changes nothing; a blank answer hides the Call and Text buttons. */
export async function syncLine(): Promise<boolean> {
  const line = await (await hubComms()).line();
  if (line === null) return false;
  const changed = await rpc<boolean>('hub_line_set', { p_number: line });
  // The public pages read settings through a shared copy; a new number shows on the next page view, not in 5 minutes.
  if (changed) siteDataChanged();
  return changed;
}

export async function syncSearchConsole() {
  const origin = setting(await siteData(), 'site_origin');
  return gscSync(origin, { begin: async () => rpc<{ due: boolean }>('gsc_sync_begin', { p_pages: (await sitemapUrls()).map((u) => ({ path: u.path })) }), finish: (p) => rpc('gsc_sync_finish', { p }) });
}

/** New and changed indexable pages are sent to IndexNow, within the day's allowance. Off while the key is blank. */
export async function sendIndexNow(): Promise<{ sent: number }> {
  const urls = (await sitemapUrls()).map((u) => ({ path: u.path, lastmod: u.lastmod ?? null }));
  const due = await rpc<{ on: boolean; key: string; origin: string; urls: Array<{ path: string; lastmod: string | null }> }>('indexnow_due', { p: urls });
  if (!due.on || !due.key || !due.urls.length || !due.origin.startsWith('https://')) return { sent: 0 };
  const r = await indexNow(due.origin, due.key, due.urls.map((u) => u.path));
  await rpc('indexnow_done', { p: { urls: due.urls, ok: r.ok, status: r.status, note: r.note ?? null } });
  return { sent: r.ok ? due.urls.length : 0 };
}

/** The SEO grid is too large for the IndexNow queue: once a day a window of its core addresses is sent (src/lib/seo-grid). Off while the key is blank. */
export async function sendIndexNowGrid(now = new Date()): Promise<{ sent: number }> {
  const due = await rpc<{ on: boolean; key: string; origin: string }>('indexnow_due', { p: [] });
  if (!due.on || !due.key || !due.origin.startsWith('https://')) return { sent: 0 };
  const { indexNowWindow } = await import('@/lib/seo-grid/engine');
  const { ADRUNNERS } = await import('@/lib/seo-grid/defs');
  const urls = indexNowWindow(ADRUNNERS, Math.floor(now.getTime() / 86_400_000));
  const r = await indexNow(due.origin, due.key, urls);
  return { sent: r.ok ? urls.length : 0 };
}

export async function runTick(now = new Date()): Promise<TickResult[]> {
  // self-healing (0045): each result is reported, a job a fix asked for runs again once, then the engine runs
  const results = await tickWithHeal(jobs, {
    // the plan first: a job that failed and is no longer in it is forgotten, every other failure stays until its next good run (0189)
    report: (r, plan) => rpc<string[]>('heal_tick_report', { p: [{ plan }, ...r.map((x) => ({ name: x.name, ok: x.ok, error: x.error }))] }),
    heal: () => rpc('job_heal')
  }, now, torontoOffset(now), SLUG, jobs);
  for (const r of results) if (!r.ok) console.error(`tick job ${r.name} failed: ${r.error ?? 'error'}`);
  return results;
}

/** One job, now, whatever its cadence (the same secret as the tick): for the runbook and the tests. Null when the name is not a job. */
export async function runJob(name: string, now = new Date()): Promise<TickResult | null> {
  const j = jobs.find((x) => x.name === name);
  if (!j) return null;
  const t0 = Date.now();
  try { await j.run(now); return { name, ok: true, ms: Date.now() - t0 }; }
  catch (e) { console.error(`job ${name} failed: ${e instanceof Error ? e.name : 'error'}`); return { name, ok: false, error: e instanceof Error ? e.name : 'error', ms: Date.now() - t0 }; }
}
