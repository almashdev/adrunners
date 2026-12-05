'use server';

import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { addressKey } from '@almash/kit/security';
import { clientIp } from '@/lib/identity';
import { env } from '@/lib/env';
import { Refusal, rpc } from '../db';

// The advertiser rates a delivered slot from the link in the delivered email. The long request token is the key.
export interface ReviewState { ok: boolean; message: string; publicUrl?: string | null }
const TOKEN = /^[0-9a-f]{64}$/;

export async function submitReview(_p: ReviewState, f: FormData): Promise<ReviewState> {
  const token = String(f.get('token') ?? '');
  if (!TOKEN.test(token)) return { ok: false, message: 'That request was not found.' };
  const key = await addressKey(clientIp(await headers()), env.visitorSalt);
  if (key && (await rpc<boolean>('rate_check', { p_key: `review:${key}`, p_max: 10, p_window: '1 hour' }).catch(() => false)) === false) return { ok: false, message: 'That is a lot of tries in a short time. Wait a little and try again.' };
  try {
    const r = await rpc<{ rating: number; public_url: string | null }>('review_submit', { p_token: token, p: { rating: String(f.get('rating') ?? ''), body: String(f.get('body') ?? '').slice(0, 2000) } });
    revalidatePath(`/review/${token}`);
    return { ok: true, message: r.rating >= 4 ? 'Thank you. We are glad it went well.' : 'Thank you. A person on our team reads every review and will be in touch.', publicUrl: r.public_url };
  } catch (e) { return { ok: false, message: e instanceof Refusal ? e.message : 'That did not save. Try again in a moment.' }; }
}
