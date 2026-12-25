import { handleVoiceUpload, MAX_VOICE_BYTES, VOICE_DAILY_CAP } from '@almash/kit/dictation';
import { rpc } from '@/server/db';
import { crossSite, readForm } from '@/server/request';
import { currentStaff } from '@/server/staff';

// Speak instead of typing (REQ-112, kit dictation): a staff member's recording becomes text and is thrown away. 60 clips a person a
// day. Never cached.
export const dynamic = 'force-dynamic';
const H = { 'cache-control': 'private, no-store' };
const no = (message: string, status: number) => Response.json({ ok: false, message }, { status, headers: H });
export async function POST(req: Request) {
  if (crossSite(req)) return no('This was sent from another website, so it was not accepted.', 403);
  const st = await currentStaff();
  if (!st) return no('Sign in first.', 401);
  if (!(await rpc<boolean>('rate_check', { p_key: `voice:${st.id}`, p_max: VOICE_DAILY_CAP, p_window: '1 day' }).catch(() => false))) return no("You have used today's voice limit. Type it, or try again tomorrow.", 429);
  const r = await handleVoiceUpload(await readForm(req, MAX_VOICE_BYTES + 64 * 1024), process.env);
  return Response.json(r.body, { status: r.status, headers: H });
}
