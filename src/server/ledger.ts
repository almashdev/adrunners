import 'server-only';
import { buildEmail, isEmailCode } from '@/emails/catalogue';
import { dollarsCents } from '@/lib/money';
import { setting } from '@/lib/site-types';
import { rpc } from './db';
import { siteData } from './site';

// The ledger sweep (@almash/kit/ledger): every money event since the last minute is posted as one balanced entry, each once
// whatever runs twice. On the 1st the database returns last month's statement for Finance; it is sent in AdRunners' look.
interface Notice { code: string; to: string[]; data: Record<string, unknown> }

const cents = (v: unknown): string => (typeof v === 'number' ? dollarsCents(v) : '');

export async function sendLedgerNotices(): Promise<{ posted: number; failed: number; sent: number }> {
  const r = await rpc<{ posted: number; failed: number; notices: Notice[] }>('api_ledger_sweep', { p: { limit: 500 } });
  if (!r.notices.length) return { posted: r.posted, failed: r.failed, sent: 0 };
  const site = await siteData();
  const origin = setting(site, 'site_origin');
  const brand = { origin, supportEmail: setting(site, 'support_email'), phone: setting(site, 'phone') || undefined };
  let sent = 0;
  for (const n of r.notices) {
    if (n.code !== 'staff_ledger_statement' || !isEmailCode(n.code)) continue;
    const d = n.data;
    const tax = (Array.isArray(d.tax) ? d.tax : []) as Array<{ line?: string; label?: string; cents?: number }>;
    const mail = buildEmail(n.code, {
      month: String(d.month ?? ''), revenue: cents(d.revenue_cents), expense: cents(d.expense_cents), net: cents(d.net_cents), owed: cents(d.owed_cents),
      tax: tax.filter((x) => ['103', '106', '109'].includes(String(x.line))).map((x) => `GST/HST line ${String(x.line)}|${cents(Number(x.cents ?? 0))}`).join('\n'),
      url: `${origin}/staff/accounting?view=pl`
    }, brand);
    for (const to of n.to) {
      await rpc('email_queue', { p_to: to, p_code: n.code, p_subject: mail.subject, p_html: mail.html, p_text: mail.text, p_category: mail.category, p_dedupe: `ledger:${String(d.from ?? d.month)}:${to}` });
      sent += 1;
    }
  }
  return { posted: r.posted, failed: r.failed, sent };
}
