import { handleVoiceUpload, MAX_VOICE_BYTES } from '@almash/kit/dictation';
import { crossSite, readForm } from '@/server/request';
import { currentStaff } from '@/server/staff';
import { mayDictate } from '@/server/voice';

// Speak instead of typing (REQ-112, kit dictation): a recording becomes text and is thrown away. Who may, and how often: src/server/voice.ts. Never cached.
export const dynamic = 'force-dynamic';
const H = { 'cache-control': 'private, no-store' };
const no = (message: string, status: number) => Response.json({ ok: false, message }, { status, headers: H });
export async function POST(req: Request) {
  if (crossSite(req)) return no('This was sent from another website, so it was not accepted.', 403);
  const st = await currentStaff();
  if (!(await mayDictate(req, st?.id ?? null))) return no("You have used today's voice limit. Type it, or try again tomorrow.", 429);
  const r = await handleVoiceUpload(await readForm(req, MAX_VOICE_BYTES + 64 * 1024), process.env);
  return Response.json(r.body, { status: r.status, headers: H });
}
