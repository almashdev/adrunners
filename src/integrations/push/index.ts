import 'server-only';
import { pushSender as phoneSender, type FcmDue, type FcmLive, type FcmOutcome } from '@almash/kit/push';
import { env } from '@/lib/env';
import { ORIGIN } from '@/lib/seo';
import { sendPush, vapidKeysValid } from '@/lib/webpush';

// Alerts leave by two ways out of one queue. A phone app: Firebase when the service account is set; outside production the
// kit's fake, which accepts every alert (a token starting "gone-" answers gone, "refuse-" refused, so the outcomes can be tested). A
// browser: its own push service, when the VAPID keys are set (docs/changes/0110_web_push_step_up.md). In production a way
// out without its key is off and its alerts wait.
export type AlertDue = FcmDue & { platform?: string | null; p256dh?: string | null; auth?: string | null };
/** `sendLive`: the Lock Screen and Dynamic Island card of an iPhone (src/server/glance.ts). */
export interface PushSender { phone: boolean; web: boolean; send(d: AlertDue): Promise<FcmOutcome>; sendLive(d: FcmLive): Promise<FcmOutcome> }

/** The browser keys, or null when they are missing or not a P-256 pair (the alerts card is then hidden). */
export function webPushKeys(): { publicKey: string; privateKey: string; subject: string } | null {
  const publicKey = env.raw('VAPID_PUBLIC_KEY'), privateKey = env.raw('VAPID_PRIVATE_KEY');
  return vapidKeysValid(publicKey, privateKey) ? { publicKey, privateKey, subject: env.raw('VAPID_SUBJECT') || ORIGIN } : null;
}

/** `refresh`: an alert also wakes the closed app for a moment, so its widget is read again (REQ-120). */
export function pushSender(): PushSender | null {
  const phone = phoneSender(env.raw('FCM_SERVICE_ACCOUNT'), { name: 'AdRunners', color: '#E8A33D', refresh: true }, { fake: !env.isProduction }), keys = webPushKeys();
  if (!phone && !keys) return null;
  const later = async (): Promise<FcmOutcome> => ({ outcome: 'retry' });
  return { phone: !!phone, web: !!keys, sendLive: phone?.sendLive ?? later,
    send: (d) => (d.platform !== 'web' ? phone?.send(d) ?? later() : keys ? sendPush({ endpoint: d.token, p256dh: d.p256dh ?? '', auth: d.auth ?? '', urgent: d.urgent, payload: d.payload }, keys) : later()) };
}
