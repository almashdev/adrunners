import 'server-only';
import { runGreetings, type GreetingRow } from '@almash/kit/greetings/model';
import { buildEmail } from '@/emails/catalogue';
import { emailSite, ownAddress } from '@/lib/site-types';
import { prefsLink } from './capture';
import { rpc } from './db';
import { unsubscribeUrl } from './links';
import { siteData } from './site';

// The tick job of the holiday greetings (0138, kit greetings): who gets one, once, and with which code is the database's rule.
// Nothing opens without our own web address and mailing address, and greetings stop at half of the day's email limit.
export async function sendGreetings(): Promise<{ queued: number; failed: number; hold?: true }> {
  const site = await siteData(), own = ownAddress(site), room = await rpc<number | null>('greeting_room');
  if (room === null || !own || !emailSite(site).mailAddress) return { queued: 0, failed: 0, hold: true };
  return runGreetings({
    open: () => rpc('greeting_open'),
    next: async (n) => (room > 0 ? rpc<GreetingRow[]>('greeting_next', { p_limit: Math.min(n, room) }) : []),
    queue: async (row, w) => {
      const url = row.solemn ? undefined : `${own}/request${w.code ? `?promo=${encodeURIComponent(w.code.code)}` : ''}`;
      const mail = buildEmail('advertiser_holiday_greeting', { hello: w.hello, greeting: w.subject, message: w.message, ...w.code, url },
        { ...emailSite(site, await prefsLink('advertiser_holiday_greeting', row.email, own)), unsubscribeUrl: unsubscribeUrl(own, row.email) });
      return rpc<boolean>('greeting_queue', { p_run: row.run_id, p_email: row.email, p_subject: mail.subject, p_html: mail.html, p_text: mail.text, p_unsubscribe: unsubscribeUrl(own, row.email, '/api/unsubscribe') });
    }
  });
}
