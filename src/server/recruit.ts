import 'server-only';
import { buildEmail } from '@/emails/catalogue';
import { emailSite, ownAddress } from '@/lib/site-types';
import { rpc } from './db';
import { unsubscribeUrl } from './links';
import { siteData } from './site';

interface Next { id: string; kind: 'person' | 'company' | 'partner'; name: string; email: string; step: 1 | 2; subject: string; body: string }

// The tick job of the outreach (0201): who, when and how many is the database's rule, and the words are the ones an Admin approved.
// A commercial message needs our own web address and our mailing address in it, so nothing goes without both.
export async function sendOutreach(): Promise<{ queued: number; hold?: true }> {
  const site = await siteData(), own = ownAddress(site), base = emailSite(site);
  if (!own || !base.mailAddress) return { queued: 0, hold: true };
  let queued = 0;
  for (const r of await rpc<Next[]>('recruit_next')) {
    const page = unsubscribeUrl(own, r.email);
    const m = buildEmail('recruit_outreach', { subject: r.subject, message: r.body, kind: r.kind, step: String(r.step), url: `${own}${r.kind === 'partner' ? '/partners' : '/deliver'}` }, { ...base, unsubscribeUrl: page });
    if (await rpc<boolean>('recruit_queue', { p_id: r.id, p_step: r.step, p_subject: m.subject, p_html: m.html, p_text: m.text, p_unsubscribe: unsubscribeUrl(own, r.email, '/api/unsubscribe') })) queued++;
  }
  return { queued };
}
