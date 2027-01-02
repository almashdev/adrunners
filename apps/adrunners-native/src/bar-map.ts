import type { BarMap } from '@almash/kit/native-app/bar-map';

// The buttons at the top of every page opened over the tabs, once for the whole app (the kit lays them out). Tabs keep the app's own top
// (Shell.tsx: the logo and the switch between portals). "start" shows only when more than one page is open.
const PRIVATE = { main: ['start'], more: ['help'] };
export const BAR_MAP: BarMap = {
  page: { main: ['account'], more: ['start', 'help'] },
  '/staff/*': { main: ['alerts'], more: ['todos', 'start', 'help'] },
  '/account/*': { main: ['start'], more: ['help'] },
  '/my-request/*': { main: ['account'], more: ['start', 'help'] },
  '/investor/*': PRIVATE, '/my-partner/*': PRIVATE, '/my-routes/*': PRIVATE, '/my-statement/*': PRIVATE, '/print-job/*': PRIVATE, '/pay/*': PRIVATE, '/invoice/*': PRIVATE, '/auth/*': PRIVATE,
  '/sign-in': PRIVATE, '/sign-up': PRIVATE, '/reset-password': PRIVATE, '/unsubscribe': PRIVATE, '/notifications/*': PRIVATE, '/waitlist/*': PRIVATE, '/run-news/*': PRIVATE, '/call/*': PRIVATE, '/review/*': PRIVATE
};
/** Where the buttons that open a page go, for this person. A page never offers itself. */
export function barLinks(path: string, roles: string[]): { alerts: string | null; todos: string | null; account: string | null; help: string | null } {
  const at = path.split(/[?#]/)[0]!, staff = at.startsWith('/staff') && roles.some((r) => ['admin', 'sales', 'ops', 'finance'].includes(r));
  const unless = (to: string) => (at === to ? null : to);
  return { alerts: staff ? unless('/staff/alerts') : null, todos: staff ? unless('/staff/todos') : null, account: roles.includes('advertiser') ? unless('/account') : null, help: unless(staff ? '/staff/guide' : '/contact') };
}
