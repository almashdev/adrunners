import type { AppPortal } from '../../Shell';
import { DistributorHome, PartnerAccount, ReferralHome } from './Partner';
import { InvestorAccount, InvestorDocuments, InvestorHome, InvestorUpdates } from './Investor';
import { PrinterHome } from './PrintJob';
import { DistributorRoutesHome } from './Routes';
import { heldKinds } from './session';

// The investor, referral partner and distributor portals. Each is shown only when this phone holds that person's session or link
// (src/screens/partner/session.ts), so one phone can switch between them without signing out.
const NO_ROUTE = { path: '', params: {} };
export const partnerPortals = (): AppPortal[] => [
  { id: 'investor', label: 'Investor', role: 'investor', icon: 'trending-up', tabs: [
    { path: '/investor', id: 'home', label: 'Dashboard', icon: 'layout-grid', render: () => <InvestorHome {...NO_ROUTE} /> },
    { path: '/investor/documents', id: 'documents', label: 'Documents', icon: 'folder', render: () => <InvestorDocuments {...NO_ROUTE} /> },
    { path: '/investor/updates', id: 'updates', label: 'Updates', icon: 'bell', render: () => <InvestorUpdates {...NO_ROUTE} /> },
    { id: 'account', label: 'Account', icon: 'circle-user', render: () => <InvestorAccount /> }
  ] },
  { id: 'referral', label: 'Referral partner', role: 'referral', icon: 'handshake', tabs: [
    { id: 'page', label: 'My page', icon: 'handshake', render: () => <ReferralHome /> },
    { id: 'account', label: 'Account', icon: 'circle-user', render: () => <PartnerAccount kind="referral" /> }
  ] },
  { id: 'distributor', label: 'Distributor', role: 'distributor', icon: 'footprints', tabs: [
    { path: '/my-routes', id: 'routes', label: 'Routes', icon: 'route', render: () => <DistributorRoutesHome /> },
    { id: 'statement', label: 'Statement', icon: 'receipt', render: () => <DistributorHome part="statement" /> },
    { id: 'documents', label: 'Documents', icon: 'folder', render: () => <DistributorHome part="documents" /> },
    { id: 'bank', label: 'Bank account', icon: 'landmark', render: () => <DistributorHome part="bank" /> },
    { id: 'account', label: 'Account', icon: 'circle-user', render: () => <PartnerAccount kind="distributor" /> }
  ] },
  { id: 'printer', label: 'Printer', role: 'printer', icon: 'printer', tabs: [
    { id: 'order', label: 'Print order', icon: 'file-text', render: () => <PrinterHome /> },
    { id: 'account', label: 'Account', icon: 'circle-user', render: () => <PartnerAccount kind="printer" /> }
  ] }
];
/** Partner roles this phone holds a session or link for. */
export const partnerRoles = async (): Promise<string[]> => heldKinds();
