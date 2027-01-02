import type { AppPortal } from '../../Shell';
import { RouteView } from '../RouteView';
import { StaffMore } from './StaffMore';
import { pathIcon } from '../../icon-names';
import { staffRole } from './session';

// One portal per staff role (the site has one staff portal whose menu depends on the role). Tabs are the role's main areas
// plus More, which lists every menu item the role sees. The shell shows a switch when a person has more than one portal.
const MAIN: Record<string, Array<[string, string, string]>> = {
  admin: [['home', 'Overview', '/staff'], ['bookings', 'Slot requests', '/staff/bookings'], ['todos', 'To do', '/staff/todos'], ['approvals', 'Approvals', '/staff/approvals']],
  sales: [['home', 'Overview', '/staff'], ['leads', 'Leads', '/staff/leads'], ['bookings', 'Slot requests', '/staff/bookings'], ['chat', 'Live chat', '/staff/chat']],
  ops: [['home', 'Overview', '/staff'], ['runs', 'Runs', '/staff/runs'], ['bookings', 'Slot requests', '/staff/bookings'], ['todos', 'To do', '/staff/todos']],
  finance: [['home', 'Overview', '/staff'], ['accounting', 'Accounting', '/staff/accounting'], ['approvals', 'Approvals', '/staff/approvals'], ['reconciliation', 'Reconciliation', '/staff/reconciliation']]
};
const LABEL: Record<string, string> = { admin: 'Admin', sales: 'Sales', ops: 'Operations', finance: 'Finance' };

/** The staff portals (Admin, Sales, Operations, Finance). */
export const staffPortals = (): AppPortal[] => Object.entries(MAIN).map(([role, tabs]) => ({
  id: `staff-${role}`, label: LABEL[role]!, role, icon: 'briefcase',
  tabs: [...tabs.map(([id, label, path]) => ({ id, label, path, icon: pathIcon(path) ?? undefined, render: () => <RouteView path={path} /> })), { id: 'more', label: 'More', icon: 'menu', render: () => <StaffMore /> }]
}));
/** Staff roles the phone is signed in as, read from the staff token (empty when not signed in or the token ended). */
export const staffRoles = async (): Promise<string[]> => { const r = await staffRole().catch(() => null); return r ? [r] : []; };
