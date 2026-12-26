import 'server-only';
import { headers } from 'next/headers';
import { createLeadsRoute, leadOp, type LeadsDeps } from '@almash/kit/leads/server';
import { addressKey } from '@almash/kit/security';
import { env } from '@/lib/env';
import { rpc } from './db';
import { clientIp } from '@/lib/identity';
import { currentStaff } from './staff';

// A form left unfinished (REQ-112): the contact typed into it, kept by the site's /api/lead/typed and the app. The database (lead_typed) makes a
// lead of it when the person does not send the form. Nothing is ever written to them by the site.
const who = async () => (await addressKey(clientIp(await headers()), env.visitorSalt)) ?? 'unknown';
const deps: LeadsDeps = {
  rpc: async <T,>(name: Parameters<LeadsDeps['rpc']>[0], p: Record<string, unknown>) =>
    (name === 'lead_typed' || name === 'lead_form_done' || name === 'lead_forget' ? rpc<T>(name, { p }) : (null as T)),   // no phone box here
  forms: { contact: { finish: false }, estimate: { finish: false }, slot_request: { finish: false }, place_lead: { finish: false } },
  // the limit fails closed: when the check cannot run, nothing is kept
  visitor: who, limit: async (action, max, window) => (await rpc<boolean>('rate_check', { p_key: `${action}:${await who()}`, p_max: max, p_window: window }).catch(() => false)) !== false,
  account: async () => null, staff: async () => !!(await currentStaff()), allowHeadless: !env.isProduction
};
export const unsentRoute = createLeadsRoute(deps);
export const unsentFromApp = (b: unknown) => leadOp({ ...deps, staff: undefined }, b && typeof b === 'object' && !Array.isArray(b) ? (b as Record<string, unknown>) : {});
