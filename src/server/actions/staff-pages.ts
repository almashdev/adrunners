'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { HANDLE_RE } from '@almash/kit/personal-page/model';
import { clientIp } from '@/lib/identity';
import { DEFAULT_DOMAIN, SITE_DOMAIN } from '@/lib/domain';
import { ORIGIN } from '@/lib/seo';
import { foreignHost } from '@/features/staff-pages/model';
import { pageRoute } from '../page-host';
import { currentStaff } from '../staff';
import { pageAct, savePage, sendPageMessage, type BotCheck, type Done } from '../staff-pages';

// The forms of staff pages (0088): a visitor's message, and the person's own page and plan. Rules: src/server/staff-pages.ts.

export interface WriteState { sent: boolean; error: string | null; at?: number; values: { name?: string; email?: string; phone?: string; message?: string } }
const text = (f: FormData, k: string, max: number) => { const v = f.get(k); return typeof v === 'string' ? v.slice(0, max) : ''; };

/** A visitor writes to a sales person. On the person's own domain the signed time of the form stands in for the bot check. */
export async function writeToPage(_p: WriteState, f: FormData): Promise<WriteState> {
  const values = { name: text(f, 'name', 120), email: text(f, 'email', 254), phone: text(f, 'phone', 32), message: text(f, 'message', 2000) }, handle = text(f, 'handle', 40);
  if (text(f, 'website', 200)) return { sent: true, error: null, values: {} };   // the hidden field: a bot hears "sent" and nothing is kept
  if (!HANDLE_RE.test(handle)) return { sent: false, error: 'This page is not taking messages right now.', values, at: Date.now() };
  const h = await headers(), other = foreignHost(h.get('host'), [SITE_DOMAIN, DEFAULT_DOMAIN, new URL(ORIGIN).hostname]);
  const own = other ? (await pageRoute(other).catch(() => null))?.handle === handle : false;
  const bot: BotCheck = own ? { by: 'stamp', value: text(f, 'stamp', 80) } : { by: 'turnstile', headers: h, token: text(f, 'turnstile', 2048) };
  const r = await sendPageMessage({ handle, ...values }, bot, clientIp(h));
  return r.ok ? { sent: true, error: null, values: {} } : { sent: false, error: r.message, values, at: Date.now() };
}

/** `at` marks a change that was kept, so the form is drawn again from what was saved. */
export interface PageState extends Done { at?: number }
/** Everything a sales person does with their own page and plan. The session says whose page it is; the form cannot. */
export async function myPageAction(_p: PageState, f: FormData): Promise<PageState> {
  const staff = await currentStaff();
  if (!staff) return { ok: false, message: 'Your session ended. Sign in again.' };
  const act = text(f, 'do', 20);
  if (act === 'save') {
    const file = f.get('photo');
    const r = await savePage(staff, { name: text(f, 'name', 200), handle: text(f, 'handle', 60), headline: text(f, 'headline', 400), bio: text(f, 'bio', 4000), items: f.getAll('items').filter((x): x is string => typeof x === 'string').slice(0, 300) },
      file instanceof File && file.size ? file : undefined);
    if (r.ok) revalidatePath('/staff/my-page');
    return r.ok ? { ...r, at: Date.now() } : r;
  }
  const r = await pageAct(staff, act, { domain: text(f, 'domain', 300), plan: text(f, 'plan', 31) });
  if (r.go) redirect(r.go);
  if (r.ok) revalidatePath('/staff/my-page');
  return { ok: r.ok, message: r.message, ...(r.ok ? { at: Date.now() } : {}) };
}
