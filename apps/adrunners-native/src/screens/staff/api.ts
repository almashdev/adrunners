// The staff API (server: src/server/mobile/staff.ts, routes: src/features/mobile/routes-staff.ts). Pure TypeScript on top of
// the app's get and post (src/api.ts createApi), so it runs under node --test; the staff token getter is passed in.
import { createApi, type Answer } from '../../api.ts';

export interface NavLink { href: string; label: string }
/** One part of the menu with its pages and what waits behind them (src/features/staff/nav.ts groupsFor). */
export interface NavGroup { id: string; label: string; count: number; items: Array<NavLink & { count: number }> }
export interface StaffMe { id: string; role: 'admin' | 'sales' | 'ops' | 'finance'; role_label: string; owner: boolean; nav: NavLink[]; groups?: NavGroup[]; admin_paths: string[] }
/** The staff desk (read 'desk', src/features/mobile/staff-view.ts deskView). */
/** `head` and the words of `late` come from a site of Jan 2, 2027 or later; an older one leaves them out. */
export interface Desk { head?: { eyebrow: string; lead: string; queues: Array<{ key: string; label: string; href: string; n: number; note: string; urgent?: boolean }>; actions: Array<{ label: string; href: string }> };
  /** What starts and ends today and tomorrow (Operations and Admins; the server's words). */
  days?: Array<{ title: string; sections: Array<{ title: string; items: Array<{ id: string; url: string; title: string; who: string; line: string; state: string | null }> }> }> | null;
  late?: Array<{ key: string; n: number; label?: string; url?: string; text?: string | null }>;
  next: Array<{ title: string; note: string; url: string; late: boolean; more_label: string | null; more_url: string | null }>;
  runs: Array<{ id: string; area: string; run_date: string; status: string; capacity: number; booked: number; this_week: boolean; unready: number }>; numbers: Array<{ key: string; label: string; url: string; text: string; compare: string }> }
export interface Overview { requests_open: number; booked: number; artwork_missing: number; leads_new: number; todos_open: number; visitors_today: number; visitors_live: number
  runs_next: Array<{ id: string; area: string; run_date: string; status: string; capacity: number; open_slots: number }> }
export interface Todo { id: string; title: string; due: string | null; done_at: string | null; created_at?: string; [k: string]: unknown }
export interface Alert { id: string; title: string; body?: string | null; read_at: string | null; created_at: string; [k: string]: unknown }
export interface Home { overview: Overview | null; todos: Todo[] | null; alerts: Alert[] | null; hub: Record<string, number> | null }
export type Value = string | number | boolean | null;

type Client = Pick<ReturnType<typeof createApi>, 'get' | 'post'>;
export function createStaffApi({ get, post }: Client) {
  return {
    /** Trade the one-time code from the browser sign-in and the PKCE verifier for a staff token. */
    signIn: (code: string, verifier: string, platform: 'ios' | 'android', device: string) => post<{ token: string; expires_in_hours: number }>('/staff/sign-in', { code, verifier, platform, device }),
    signOut: () => post<Record<string, never>>('/staff/sign-out', {}),
    me: () => get<StaffMe>('/staff/me'),
    home: () => get<Home>('/staff/overview'),
    live: () => get<{ versions: Record<string, number> }>('/staff/live'),
    /** The page this person opened: their alerts that point at it are read, on every device. */
    seen: (path: string) => post<{ read: number }>('/staff/seen', { path }),
    /** One door read by name (the allowlist is STAFF_READS on the server), e.g. read<Lead[]>('leads'). */
    read: <T>(name: string, p: Record<string, Value> = {}) => post<T>('/staff/read', { name, p }),
    /** One staff write by the site's action name, e.g. act('todo_close', { id }). The answer carries the site's words. */
    act: (name: string, p: Record<string, Value> = {}) => post<{ message: string }>('/staff/do', { name, p })
  };
}
export type StaffApi = ReturnType<typeof createStaffApi>;
export type { Answer };

/** The topics whose versions moved between two reads of /staff/live (the site's Live component refetches on these). */
export const movedTopics = (before: Record<string, number> | null, after: Record<string, number>, topics: string[]): boolean =>
  before !== null && topics.some((t) => (before[t] ?? 0) !== (after[t] ?? 0));

/** The site path a staff screen may open for a role: null when it is open, '/staff' when an Admin-only page is closed to it. */
export const guardPath = (me: Pick<StaffMe, 'role' | 'admin_paths'>, path: string): string | null =>
  me.role !== 'admin' && me.admin_paths.some((a) => path === a || path.startsWith(`${a}/`)) ? '/staff' : null;
