import 'server-only';
import { parseFcmAccount, sendFcm, type FcmDue, type FcmOutcome } from '@almash/kit/push';
import { env } from '@/lib/env';
import { ORIGIN } from '@/lib/seo';
import { sendPush, vapidKeysValid } from '@/lib/webpush';

// Alerts leave by two ways out of one queue. A phone app: Firebase when the service account is set; outside production a fake
// that accepts every alert (a token starting "gone-" answers gone, "refuse-" refused, so the outcomes can be tested). A
// browser: its own push service, when the VAPID keys are set (docs/changes/0109_web_push_step_up.md). In production a way
// out without its key is off and its alerts wait.
export type AlertDue = FcmDue & { platform?: string | null; p256dh?: string | null; auth?: string | null };
export interface PushSender { phone: boolean; web: boolean; send(d: AlertDue): Promise<FcmOutcome> }

/** The browser keys, or null when they are missing or not a P-256 pair (the alerts card is then hidden). */
export function webPushKeys(): { publicKey: string; privateKey: string; subject: string } | null {
  const publicKey = env.raw('VAPID_PUBLIC_KEY'), privateKey = env.raw('VAPID_PRIVATE_KEY');
  return vapidKeysValid(publicKey, privateKey) ? { publicKey, privateKey, subject: env.raw('VAPID_SUBJECT') || ORIGIN } : null;
}

export function pushSender(): PushSender | null {
  const acc = parseFcmAccount(env.raw('FCM_SERVICE_ACCOUNT')), keys = webPushKeys(), fake = !acc && !env.isProduction;
  if (!acc && !fake && !keys) return null;
  return { phone: !!acc || fake, web: !!keys, send: async (d) => {
    if (d.platform === 'web') return keys ? sendPush({ endpoint: d.token, p256dh: d.p256dh ?? '', auth: d.auth ?? '', urgent: d.urgent, payload: d.payload }, keys) : { outcome: 'retry' };
    if (acc) return sendFcm(d, acc, { name: 'AdRunners', color: '#E8A33D' });
    return d.token.startsWith('gone-') ? { outcome: 'gone' } : d.token.startsWith('refuse-') ? { outcome: 'refused', error: '400 INVALID_ARGUMENT' } : { outcome: 'sent' };
  } };
}
