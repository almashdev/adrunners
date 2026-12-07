import type { MobileModule } from './ctx';

// REQ-094 native app, partner area. Routes: src/features/mobile/routes-partner.ts.
export const partnerModule: MobileModule = async (ctx) => {
  switch (`${ctx.route.method} ${ctx.route.path}`) {
    default: return null;
  }
};
