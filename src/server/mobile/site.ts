import type { MobileModule } from './ctx';

// REQ-094 native app, site area. Routes: src/features/mobile/routes-site.ts.
export const siteModule: MobileModule = async (ctx) => {
  switch (`${ctx.route.method} ${ctx.route.path}`) {
    default: return null;
  }
};
