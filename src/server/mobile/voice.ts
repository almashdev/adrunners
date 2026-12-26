import 'server-only';
import { createHash } from 'node:crypto';
import { MAX_VOICE_BYTES, VOICE_DAILY_CAP, appVoice } from '@almash/kit/dictation';
import { bearerToken } from '@/features/mobile/contract';
import { rpc } from '../db';
import { readForm } from '../request';
import type { MobileModule } from './ctx';
import { resolveStaffToken } from './staff-auth';

// A clip from the app becomes words and is thrown away (REQ-112, kit dictation). Clips a person a day.
const MEMBER_CLIPS = 20;

export const voiceModule: MobileModule = async ({ req, route }) => {
  if (route.path !== '/voice') return null;
  const token = bearerToken(req.headers.get('authorization'));
  const staff = token ? await resolveStaffToken(token) : null;
  const who = staff?.id ?? (token ? await rpc<string | null>('mobile_session_auth', { p_hash: createHash('sha256').update(token).digest('hex') }) : null);
  const within = async (id: string) => (await rpc<boolean>('rate_check', { p_key: `voice:${id}`, p_max: staff ? VOICE_DAILY_CAP : MEMBER_CLIPS, p_window: '1 day' })) === true;
  // read only for a person who is signed in, and only up to the largest clip
  const form = who && route.method === 'POST' ? await readForm(req, MAX_VOICE_BYTES + 64 * 1024) : null;
  const r = await appVoice(route.method === 'POST' ? new Request(req.url, { method: 'POST', body: form ?? new FormData() }) : req, { who, within, env: process.env });
  return Response.json(r.body, { status: r.status, headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
};
