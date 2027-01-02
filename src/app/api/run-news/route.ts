import { isPerson } from '@/server/person';
import { crossSite, json, readJson } from '@/server/request';
import { askRunNews, setRunNews } from '@/server/run-news';

export const dynamic = 'force-dynamic';
// Ask for new run dates by email, or confirm, change or stop them with the private link ({key}). Same guards as the other public forms.
export async function POST(req: Request) {
  if (crossSite(req)) return json({ ok: false, message: 'This form was sent from another website, so it was not accepted.' }, 403);
  const b = await readJson(req, 4000);
  if (!b) return json({ ok: false, message: 'The form could not be read. Reload the page and try again.' }, 400);
  if (typeof b.key === 'string') { const r = await setRunNews(b.key.slice(0, 100), b); return json({ ok: r.ok, message: r.message }, r.status ?? 200); }
  if (typeof b.website === 'string' && b.website.trim()) return json({ ok: true, message: 'Check your email.' });
  if (!(await isPerson(req.headers, typeof b.turnstile === 'string' ? b.turnstile.slice(0, 2048) : undefined))) return json({ ok: false, message: 'We could not confirm you are a person. Tick the check again and send once more.' }, 400);
  const r = await askRunNews(req, b);
  return json({ ok: r.ok, message: r.message }, r.status ?? 200);
}
