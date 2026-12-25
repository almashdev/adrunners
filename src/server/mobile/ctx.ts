import type { MoneyDecision } from '@almash/kit/sso';
import type { MobileRoute } from '@/features/mobile/contract';

/** What a mobile module gets for one call. `authId` is set for member routes, `staff` for staff routes (src/server/mobile/staff-auth.ts). */
export interface MobileCtx {
  req: Request; url: URL; route: MobileRoute; id: string | null; params: Record<string, string>;
  authId: string | null; token: string | null; staff: { id: string; role: string; aal: number; money: MoneyDecision } | null; origin: string;
  ok: <T>(data: T) => Response; fail: (error: string, code: 'auth' | 'not_found' | 'refused' | 'rate' | 'bad_request' | 'step_up', status: number, doc?: unknown) => Response;
}
/** A module answers the routes it owns (`METHOD /path`) and returns null for any other. */
export type MobileModule = (ctx: MobileCtx) => Promise<Response | null>;
