import type { MobileModule } from './ctx';

// REQ-094 native app, staff area. Routes: src/features/mobile/routes-staff.ts. Sign-in and the token: staff-auth.ts.
export const staffModule: MobileModule = async (ctx) => {
  switch (`${ctx.route.method} ${ctx.route.path}`) {
    default: return null;
  }
};
