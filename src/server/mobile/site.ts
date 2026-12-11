import { readPagePath } from '@/features/mobile/blocks';
import type { MobileModule } from './ctx';
import { buildPage } from './pages/index';
import { notFoundPage } from './pages/site';

// REQ-094 native app, site area. Routes: src/features/mobile/routes-site.ts.
export const siteModule: MobileModule = async (ctx) => {
  switch (`${ctx.route.method} ${ctx.route.path}`) {
    case 'GET /page': {
      // "/__menu?in=1" carries its one flag after a question mark; every other path is a plain site path.
      const raw = (ctx.url.searchParams.get('path') ?? '').slice(0, 220);
      const [p, flag] = raw.split('?', 2);
      const path = readPagePath(p);
      if (!path) return ctx.fail('That page address could not be read.', 'bad_request', 400);
      const doc = await buildPage(path, ctx.origin, flag === 'in=1').catch(() => 'error' as const);
      if (doc === 'error') return ctx.fail('This page could not load just now. Try again in a moment.', 'refused', 503);
      if (doc) return ctx.ok(doc);
      // Unknown path: code not_found, with the 404 page the app can draw.
      return new Response(JSON.stringify({ ok: false, error: 'That page was not found.', code: 'not_found', data: notFoundPage(path) }),
        { status: 404, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
    }
    default: return null;
  }
};
