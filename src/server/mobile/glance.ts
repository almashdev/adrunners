import 'server-only';
import { createHash } from 'node:crypto';
import { glanceView, type GlanceFacts } from '@/features/mobile/glance-view';
import { readPartnerToken } from '@/features/mobile/partner-input';
import { GLANCE_ROUTES, readGlanceCard, readGlancePhone } from '@/features/mobile/routes-glance';
import { Refusal, rpc } from '../db';
import { readJson } from '../request';
import type { MobileCtx, MobileModule } from './ctx';

// The widget and the card of one phone (REQ-120). Whose phone it is comes from the sign-in, or for a distributor from the
// private link they hold, never from what the body says about itself (0114 app.glance_who).
const OUT = 'Sign in again to continue.';
async function open(ctx: MobileCtx, who: Record<string, unknown>, body: unknown): Promise<Response> {
  const a = await rpc<{ showing: string | null; seen: string[]; facts: GlanceFacts }>('glance_open', { p: { ...readGlancePhone(body), ...who } });
  const { view, refused } = glanceView(a.facts);
  // what was refused and why, never the words themselves
  if (refused.length) console.warn(`glance ${a.facts.kind}: ${refused.join('; ')}`);
  return ctx.ok({ view, showing: a.showing, seen: a.seen });
}
async function card(ctx: MobileCtx, who: Record<string, unknown>, body: unknown): Promise<Response> {
  const c = readGlanceCard(body);
  return c ? ctx.ok(await rpc('glance_card_of', { p: { ...c, ...who } })) : ctx.fail('That is not a card.', 'bad_request', 400);
}

export const glanceModule: MobileModule = async (ctx) => {
  if (!GLANCE_ROUTES.some((r) => r.path === ctx.route.path && r.method === ctx.route.method)) return null;
  const body = await readJson(ctx.req);
  if (ctx.route.path === '/glance/forget') {
    const { token } = readGlancePhone(body);
    if (token) await rpc('glance_forget', { p_token: token });
    return ctx.ok({});
  }
  const who = ctx.staff ? { kind: 'staff', staff: ctx.staff.id } : ctx.authId ? { kind: 'advertiser', auth: ctx.authId, session: ctx.token ? createHash('sha256').update(ctx.token).digest('hex') : null } : { kind: 'distributor', link: readPartnerToken(body) };
  try { return await (ctx.route.path.endsWith('/card') ? card : open)(ctx, who, body); }
  // the app forgets the phone and empties the widget on this answer
  catch (e) { if (e instanceof Refusal && e.message === OUT) return ctx.fail(OUT, 'auth', 401); throw e; }
};
