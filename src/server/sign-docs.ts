import 'server-only';
import { after } from 'next/server';
import type { SignMail } from '@almash/kit/sign-docs';
import { createSignDocs } from '@almash/kit/sign-docs/server';
import { buildEmail, isEmailCode } from '@/emails/catalogue';
import { storage } from '@/integrations/storage';
import type { FnName } from '@/lib/db/types';
import { env } from '@/lib/env';
import { clientIp } from '@/lib/identity';
import { emailSite, ownAddress } from '@/lib/site-types';
import { Refusal, rpc } from './db';
import { crossSite } from './request';
import { siteData } from './site';
import { door, type DoorStaff } from './staff';

/** An address that bounced gets nothing, and staff are told so at once: the answer is false. */
async function mail(m: SignMail & { url: string }): Promise<boolean> {
  if (!isEmailCode(m.code)) return false;
  try {
    const e = buildEmail(m.code, { name: m.vars.name, number: m.vars.number, title: m.vars.title, due_on: m.vars.due_on, reason: m.vars.note, url: m.url }, emailSite(await siteData()));
    return await rpc<boolean>('sign_tell', { p_code: m.code, p_to: m.to, p_subject: e.subject, p_html: e.html, p_text: e.text, p_dedupe: m.dedupe });
  } catch (e) { console.error(`email ${m.code} was not queued: ${e instanceof Error ? e.name : 'error'}`); return false; }
}

// Documents to sign (kit sign-docs, REQ-112; first built as 0111). The database decides who sees what; the kit moves the PDFs,
// makes the signed copy and answers the requests.
export const signDocs = createSignDocs<DoorStaff>({
  door: (staff, kind, name, p) => door(staff, kind, name, p),
  rpc: (fn, args) => rpc(fn as FnName, args),
  store: storage,
  mail,
  isRefusal: (e): e is Error => e instanceof Refusal,
  // no address of our own yet (0112): nothing goes out with a link that would stop working
  origin: async () => ownAddress(await siteData()),
  crossSite,
  clientIp,
  salt: env.visitorSalt,
  timeZone: 'America/Toronto',
  base: '/staff/documents',
  later: (work) => after(work)
});

/** Emails with a link to sign that a job asks for (0220). One that does not go out is taken back, so the next tick sends it again. */
export async function postSignMail(list: SignMail[]): Promise<number> {
  const own = list.length ? ownAddress(await siteData()) : null, lost: string[] = [];
  for (const m of list) {
    const due = m.vars.due_on ? new Date(`${m.vars.due_on}T12:00:00Z`).toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }) : undefined;
    const sent = own ? await mail({ ...m, vars: { ...m.vars, ...(due ? { due_on: due } : {}) }, url: `${own}${m.vars.path ?? ''}` }) : false;
    if (!sent && m.signer) lost.push(m.signer);
  }
  if (lost.length) await rpc('sign_doc_untold', { p_signers: lost });
  return list.length - lost.length;
}
