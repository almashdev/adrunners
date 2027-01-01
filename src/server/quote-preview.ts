import 'server-only';
import { buildEmail, isEmailCode } from '@/emails/catalogue';
import { emailSite, setting } from '@/lib/site-types';
import { noticeVars } from './notices';
import { siteData } from './site';
import { door, type DoorStaff } from './staff';

// The quote email as the advertiser would get it (0189). The database really makes the quote and takes it back, so the numbers
// are the ones that go out; the words come from the same template. The advertiser's private link is left out.
export const NO_PREVIEW = 'This advertiser has no email address, so no email goes out. Call them with the price.';
export interface QuotePreview { to: string; subject: string; text: string }
const LINK = '(their private link)';
export async function quotePreview(staff: DoorStaff, p: { id: string; amount: string; note: string }): Promise<QuotePreview | null> {
  const r = await door<{ ok: boolean; code?: string; to?: string | null; vars?: Record<string, unknown> }>(staff, 'staff_read', 'quote_preview', p);
  if (!r.ok || !r.code || !isEmailCode(r.code) || !r.to) return null;
  const site = await siteData();
  const vars = noticeVars({ code: r.code, audience: 'advertiser', vars: r.vars ?? {} }, setting(site, 'site_origin'));
  const mail = buildEmail(r.code, { ...vars, url: LINK }, emailSite(site));
  return { to: r.to, subject: mail.subject, text: mail.text };
}
