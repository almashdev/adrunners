import 'server-only';
import { tick, type Job, type TickResult } from '@almash/kit/platform';
import { buildEmail } from '@/emails/catalogue';
import { rpc } from './db';
import { sendDue } from './outbox';
import { siteData } from './site';
import { setting } from '@/lib/site-types';

// The one minute endpoint (kit platform tick). The server's scheduler calls it every minute with the shared secret.
// Times are Toronto time (offset from the server's clock).
const torontoOffset = (now: Date): number => {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', hour12: false, hour: '2-digit', minute: '2-digit' }).formatToParts(now);
  const h = Number(parts.find((p) => p.type === 'hour')?.value) % 24, m = Number(parts.find((p) => p.type === 'minute')?.value);
  let diff = h * 60 + m - (now.getUTCHours() * 60 + now.getUTCMinutes());
  if (diff > 720) diff -= 1440; if (diff < -720) diff += 1440;
  return diff;
};

const jobs: Job[] = [
  { name: 'outbox', every: 1, run: () => sendDue() },
  { name: 'runs_plan', dailyAt: '03:10', run: () => rpc('job_runs_plan') },
  { name: 'run_due', dailyAt: '08:00', run: () => rpc('job_run_due') },
  { name: 'rate_limit_purge', dailyAt: '03:20', run: () => rpc('rate_limit_purge') },
  { name: 'visitor_purge', dailyAt: '03:30', run: () => rpc('job_visitor_purge') },
  { name: 'requests_waiting', dailyAt: '09:00', weekdays: [1, 2, 3, 4, 5], run: async (now) => {
    const w = await rpc<{ count: number; oldest_hours: number; to: string | null }>('requests_waiting', { p_hours: 3 });
    if (!w.count || !w.to) return;
    const site = await siteData();
    const origin = setting(site, 'site_origin');
    const mail = buildEmail('staff_request_waiting', { count: String(w.count), oldest: `${w.oldest_hours} hours`, url: `${origin}/staff/bookings` }, { origin, supportEmail: setting(site, 'support_email') });
    await rpc('email_queue', { p_to: w.to, p_code: 'staff_request_waiting', p_subject: mail.subject, p_html: mail.html, p_text: mail.text, p_category: mail.category, p_dedupe: `waiting:${now.toISOString().slice(0, 10)}` });
  } }
];

export async function runTick(now = new Date()): Promise<TickResult[]> {
  const results = await tick(jobs, now, torontoOffset(now));
  for (const r of results) if (!r.ok) console.error(`tick job ${r.name} failed: ${r.error ?? 'error'}`);
  return results;
}
