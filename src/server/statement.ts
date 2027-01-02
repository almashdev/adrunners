import 'server-only';
import { monthWords, type MonthStatement } from '@/features/partner/copy';
import { setting } from '@/lib/site-types';
import { rpc } from './db';
import { statementPdf } from './pdf';
import { siteData } from './site';

/** One monthly statement of a distributor as PDF (0209): by their private link and the month, or for Finance and Admin by its id. Null when it is not theirs. */
export async function statementFile(who: { token: string; month: string } | { staff: string; id: string }): Promise<Response | null> {
  const ok = 'token' in who ? /^[0-9a-f]{64}$/.test(who.token) && /^\d{4}-(0[1-9]|1[0-2])-01$/.test(who.month) : /^[0-9a-f-]{36}$/.test(who.id);
  if (!ok) return null;
  const s = await rpc<(MonthStatement & { name: string; status: string }) | null>('statement_file', 'token' in who ? { p_token: who.token, p_month: who.month } : { p_token: null as unknown as string, p_month: null as unknown as string, p_staff: who.staff, p_id: who.id });
  if (!s) return null;
  const site = await siteData();
  const pdf = await statementPdf(s, { name: 'AdRunners', origin: setting(site, 'site_origin'), support_email: setting(site, 'support_email') });
  return new Response(pdf as BodyInit, { headers: { 'content-type': 'application/pdf', 'content-disposition': `attachment; filename="adrunners-statement-${monthWords(s.month).toLowerCase().replace(' ', '-')}.pdf"`,
    'x-content-type-options': 'nosniff', 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' } });
}
