'use server';

import type { AlertsAs } from '@/features/alerts/model';
import { LINK_TOKEN } from '@/features/routes/model';
import { currentAccount } from '../account';
import { Refusal, rpc } from '../db';
import { linkMay } from '../routes';
import { currentStaff, door } from '../staff';

// Alerts in a browser (0109): is this browser on, turn it on or off, send a test. Who is asking comes from the session or the
// private link, never from the call; the database keeps the browser and checks the rest (app.web_push).
export interface AlertsSay { on: boolean; n: number; who: string }
export type AlertsAnswer = { ok: true; data: AlertsSay } | { ok: false; message: string };
export interface AlertsCall { do: 'state' | 'on' | 'off' | 'test'; endpoint?: string; p256dh?: string; auth?: string; device?: string }
const SIGN_IN: AlertsAnswer = { ok: false, message: 'Your session ended. Sign in again.' };

export async function browserAlerts(as: AlertsAs, link: string | null, c: AlertsCall): Promise<AlertsAnswer> {
  const cut = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : undefined);
  const p = { do: ['on', 'off', 'test'].includes(c?.do) ? c.do : 'state', endpoint: cut(c?.endpoint, 1000), p256dh: cut(c?.p256dh, 100), auth: cut(c?.auth, 100), device: cut(c?.device, 80) };
  try {
    let ref: string, run: () => Promise<AlertsSay>;
    if (as === 'staff') {
      const s = await currentStaff();
      if (!s) return SIGN_IN;
      ref = s.id; run = () => door<AlertsSay>(s, p.do === 'state' ? 'staff_read' : 'staff_do', 'web_push', p);
    } else if (as === 'advertiser') {
      const a = await currentAccount();
      if (!a) return SIGN_IN;
      ref = a.authId; run = () => rpc<AlertsSay>('web_push', { p_kind: 'advertiser', p_ref: a.authId, p });
    } else {
      if (typeof link !== 'string' || !LINK_TOKEN.test(link)) return { ok: false, message: 'Open the link in your newest email again.' };
      ref = link; run = () => rpc<AlertsSay>('web_push', { p_kind: 'distributor', p_ref: link, p });
    }
    if (p.do !== 'state' && !(await linkMay('web-push', ref, 30, '1 hour'))) return { ok: false, message: 'That is a lot of changes in a short time. Try again in an hour.' };
    return { ok: true, data: await run() };
  } catch (e) { return { ok: false, message: e instanceof Refusal ? e.message : 'That did not save. Try again in a moment.' }; }
}
