import { pageField } from '@almash/kit/track';
import { addressKey, verifyTurnstile } from '@almash/kit/security';
import { env } from '@/lib/env';
import { rpc, Refusal } from '@/server/db';
import { clientIp, crossSite, json, readJson } from '@/server/request';

export const dynamic = 'force-dynamic';
const s = (v: unknown, max: number): string | undefined => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);

// The discount game: the bot check and a rate limit per address, then the database draws the prize, makes the code
// and the lead. The prize is never decided in the browser.
export async function POST(req: Request): Promise<Response> {
  if (crossSite(req)) return json({ ok: false, message: 'This form was sent from another website, so it was not accepted.' }, 403);
  const body = await readJson(req, 4000);
  if (!body) return json({ ok: false, message: 'The form could not be read. Reload the page and try again.' }, 400);
  if (s(body.website, 200)) return json({ ok: false, message: 'The game is closed right now.' }, 400);
  const ip = clientIp(req);
  if (!(await verifyTurnstile({ secret: env.turnstileSecret, token: s(body.turnstile, 2048), ip: ip === 'unknown' ? null : ip, allowMissingSecret: !env.isProduction }))) {
    return json({ ok: false, message: 'We could not confirm you are a person. Tick the check again and try once more.' }, 400);
  }
  const key = await addressKey(ip, env.visitorSalt);
  if (key && (await rpc<boolean>('rate_check', { p_key: `game:${key}`, p_max: 5, p_window: '1 hour' }).catch(() => false)) === false) {
    return json({ ok: false, message: 'That is a lot of tries in a short time. Wait a little and try again.' }, 429);
  }
  try {
    const r = await rpc<{ code: string; prize: string; ends_at: string; repeat: boolean }>('game_claim', { p: {
      email: s(body.email, 254), name: s(body.name, 120), phone: s(body.phone, 32), visitor: /^[0-9a-f-]{36}$/.test(String(body.device)) ? `d:${String(body.device)}` : undefined, path: pageField(body.path, 500),
      remind: body.remind !== false, consent_marketing: body.consent_marketing === true } });
    return json({ ok: true, ...r });
  } catch (e) {
    return json({ ok: false, message: e instanceof Refusal ? e.message : 'The game could not be played just now. Try again in a moment.' }, e instanceof Refusal ? 422 : 500);
  }
}
