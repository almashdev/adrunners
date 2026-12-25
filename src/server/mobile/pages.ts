import 'server-only';
import { readPageSave } from '@/features/mobile/routes-pages';
import { cnameTarget, ITEMS_TITLE, pageCards, pageChoices, planScreen } from '@/features/staff-pages/model';
import { paymentsReady } from '@/integrations/payments';
import { SITE_DOMAIN } from '@/lib/domain';
import { setting } from '@/lib/site-types';
import { pageRoute } from '../page-host';
import { clientIp, readJson } from '../request';
import { siteData, siteDataFresh } from '../site';
import type { DoorStaff } from '../staff';
import { myPage, myPhoto, pageAct, PHOTO_MAX, photoFile, photoPath, savePage, sendPageMessage, setPhoto, staffPage, type Done } from '../staff-pages';
import type { MobileCtx, MobileModule } from './ctx';
import { doorStaff } from './staff-auth';

// The phone app's side of staff pages (REQ-115, 0088). Routes: src/features/mobile/routes-pages.ts. Every write is the one the
// website makes (src/server/staff-pages.ts); the token says whose page it is.
const GONE = 'That page is not here any more.';
const short = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');

async function mine(s: DoorStaff) {
  const [me, site] = await Promise.all([myPage(s), siteDataFresh()]);
  const key = me.mine.page?.photo_key ?? null;
  return { name: me.name, mine: me.mine, origin: setting(site, 'site_origin'), cname: cnameTarget(SITE_DOMAIN), items_title: ITEMS_TITLE, photo: photoFile(key),
    choices: pageChoices(site).map(({ id, title, note }) => ({ id, title, note })), plan: planScreen(me.plan, paymentsReady()) };
}
const after = async (ctx: MobileCtx, s: DoorStaff, r: Done & { go?: string }) => (r.ok ? ctx.ok({ message: r.message, go: r.go ?? null, page: await mine(s).catch(() => null) }) : ctx.fail(r.message, 'refused', 422));

export const pagesModule: MobileModule = async (ctx) => {
  const { req, params } = ctx, handle = params.handle ?? '', key = `${ctx.route.method} ${ctx.route.path}`;
  switch (key) {
    case 'GET /page/:handle': {
      const p = await staffPage(handle);
      if (!p) return ctx.fail(GONE, 'not_found', 404);
      const { ref_days } = await pageRoute(null), { photo_key: _k, items, ...page } = p;
      return ctx.ok({ ...page, photo: photoPath(p), items_title: ITEMS_TITLE, items: pageCards(await siteData(), items), ref_days });
    }
    case 'POST /page/:handle': {
      const b = (await readJson(req, 6000)) ?? {};
      if (short(b.website, 200).trim()) return ctx.ok({ message: 'Sent.' });
      const r = await sendPageMessage({ handle, name: short(b.name, 120), email: short(b.email, 254), phone: short(b.phone, 32), message: short(b.message, 2000) }, { by: 'app' }, clientIp(req));
      return r.ok ? ctx.ok({ message: 'Your message is on its way.' }) : ctx.fail(r.message, 'refused', 422);
    }
  }
  if (!key.includes(' /staff/my-page') || !ctx.staff) return null;
  const s = doorStaff(ctx.staff);
  switch (key) {
    case 'GET /staff/my-page': return ctx.ok(await mine(s));
    case 'POST /staff/my-page': {
      const b = (await readJson(req, 40_000)) ?? {}, act = short(b.do, 20);
      return after(ctx, s, act === 'save' ? await savePage(s, readPageSave(b)) : await pageAct(s, act, { domain: short(b.domain, 300), plan: short(b.plan, 31) }));
    }
    case 'GET /staff/my-page/photo': return myPhoto(s);
    case 'POST /staff/my-page/photo': {
      const size = Number(req.headers.get('content-length') ?? '0');
      if (!size || size > PHOTO_MAX + 64 * 1024) return ctx.fail('The photo is larger than 8 MB. Pick a smaller one.', 'bad_request', 413);
      const form = await req.formData().catch(() => null), file = form?.get('file');
      if (!form) return ctx.fail('The photo could not be read. Try again.', 'bad_request', 400);
      return after(ctx, s, await setPhoto(s, file instanceof File && file.size ? file : null));
    }
  }
  return null;
};
