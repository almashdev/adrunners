import type { MobileModule } from './ctx';

// REQ-094 native app, account area. Routes: src/features/mobile/routes-account.ts.
export const accountModule: MobileModule = async (ctx) => {
  switch (`${ctx.route.method} ${ctx.route.path}`) {
    default: return null;
  }
};
