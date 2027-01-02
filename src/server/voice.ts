import 'server-only';
import { addressKey } from '@almash/kit/security';
import { VOICE_DAILY_CAP } from '@almash/kit/dictation';
import { env } from '@/lib/env';
import { rpc } from './db';
import { clientIp } from './request';

// Who may turn a clip into words on the website: staff as before, and a person on a request, a problem report or a route. Somebody
// without a staff sign-in gets 20 clips a day for each address, and all of them together 300, so nobody can run up the bill.
const VISITOR_CLIPS = 20, VISITORS_TOGETHER = 300;
const within = async (key: string, max: number) => (await rpc<boolean>('rate_check', { p_key: key, p_max: max, p_window: '1 day' }).catch(() => false)) === true;
export async function mayDictate(req: Request, staffId: string | null): Promise<boolean> {
  if (staffId) return within(`voice:${staffId}`, VOICE_DAILY_CAP);
  const key = await addressKey(clientIp(req), env.visitorSalt);
  return !!key && (await within(`voice:visitor:${key}`, VISITOR_CLIPS)) && within('voice:visitors', VISITORS_TOGETHER);
}
