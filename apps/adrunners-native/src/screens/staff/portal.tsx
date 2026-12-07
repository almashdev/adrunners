import type { Portal } from '@almash/kit/native-app/PortalShell';
import { RouteView } from '../RouteView';
import { StaffMore } from './StaffMore';
import { staffMe } from './session';

// One portal per staff role (the site has one staff portal whose menu depends on the role). Tabs are the role's main areas
// plus More, which lists every menu item the role sees. PortalShell shows a switch when a person has more than one portal.
const MAIN: Record<string, Array<[string, string, string]>> = {
  admin: [['home', 'Overview', '/staff'], ['bookings', 'Slot requests', '/staff/bookings'], ['todos', 'To do', '/staff/todos'], ['approvals', 'Approvals', '/staff/approvals']],
  sales: [['home', 'Overview', '/staff'], ['leads', 'Leads', '/staff/leads'], ['bookings', 'Slot requests', '/staff/bookings'], ['chat', 'Live chat', '/staff/chat']],
  ops: [['home', 'Overview', '/staff'], ['runs', 'Runs', '/staff/runs'], ['bookings', 'Slot requests', '/staff/bookings'], ['todos', 'To do', '/staff/todos']],
  finance: [['home', 'Overview', '/staff'], ['accounting', 'Accounting', '/staff/accounting'], ['approvals', 'Approvals', '/staff/approvals'], ['reconciliation', 'Reconciliation', '/staff/reconciliation']]
};
const LABEL: Record<string, string> = { admin: 'Admin', sales: 'Sales', ops: 'Operations', finance: 'Finance' };

/** The staff portals (Admin, Sales, Operations, Finance). */
export const staffPortals = (): Portal[] => Object.entries(MAIN).map(([role, tabs]) => ({
  id: `staff-${role}`, label: LABEL[role]!, role,
  tabs: [...tabs.map(([id, label, path]) => ({ id, label, render: () => <RouteView path={path} /> })), { id: 'more', label: 'More', render: () => <StaffMore /> }]
}));
/** Staff roles the phone is signed in as, read from the staff token (empty when not signed in or the token ended). */
export const staffRoles = async (): Promise<string[]> => { const me = await staffMe(true).catch(() => null); return me ? [me.role] : []; };
