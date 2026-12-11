import { readPagePath } from '@/features/mobile/view';
import type { MobileModule } from './ctx';
import { buildPage, isNotFound } from './pages/index';

// REQ-094 native app, site area. Routes: src/features/mobile/routes-site.ts. GET /v/<site path> answers the kit view document the
// app's ViewScreen draws; a path nothing knows answers HTTP 404 with the 404 page as `doc` (the kit screen draws it).
export const siteModule: MobileModule = async (ctx) => {
  switch (`${ctx.route.method} ${ctx.route.path}`) {
    case 'GET /v/*': {
      // "/__menu?in=1" carries its one flag in the query; every other path is a plain site path.
      const path = readPagePath(`/${ctx.params.rest ?? ''}`);
      if (!path) return ctx.fail('That page address could not be read.', 'bad_request', 400);
      const doc = await buildPage(path, ctx.origin, ctx.url.searchParams.get('in') === '1').catch(() => null);
      if (doc && isNotFound(doc)) return ctx.fail('That page was not found.', 'not_found', 404, doc);
      return doc ? ctx.ok(doc) : ctx.fail('This page could not load just now. Try again in a moment.', 'refused', 503);
    }
    default: return null;
  }
};
