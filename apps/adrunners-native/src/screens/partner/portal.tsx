import type { Portal } from '@almash/kit/native-app/PortalShell';
import { BRAND } from '../../brand';
import { DistributorHome, PartnerAccount, ReferralHome } from './Partner';
import { InvestorAccount, InvestorDocuments, InvestorHome, InvestorUpdates } from './Investor';
import { DistributorRoutesHome } from './Routes';
import { heldKinds } from './session';

// The investor, referral partner and distributor portals. Each is shown only when this phone holds that person's session or link
// (src/screens/partner/session.ts), so one phone can switch between them without signing out.
const NO_ROUTE = { path: '', params: {} };
export const partnerPortals = (): Portal[] => [
  { id: 'investor', label: 'Investor', role: 'investor', tabs: [
    { id: 'home', label: 'Dashboard', render: () => <InvestorHome {...NO_ROUTE} /> },
    { id: 'documents', label: 'Documents', render: () => <InvestorDocuments {...NO_ROUTE} /> },
    { id: 'updates', label: 'Updates', render: () => <InvestorUpdates {...NO_ROUTE} /> },
    { id: 'account', label: 'Account', render: () => <InvestorAccount /> }
  ] },
  { id: 'referral', label: 'Referral partner', role: 'referral', tabs: [
    { id: 'page', label: `${BRAND.name} page`, render: () => <ReferralHome /> },
    { id: 'account', label: 'Account', render: () => <PartnerAccount kind="referral" /> }
  ] },
  { id: 'distributor', label: 'Distributor', role: 'distributor', tabs: [
    { id: 'routes', label: 'Routes', render: () => <DistributorRoutesHome /> },
    { id: 'statement', label: 'Statement', render: () => <DistributorHome part="statement" /> },
    { id: 'bank', label: 'Bank account', render: () => <DistributorHome part="bank" /> },
    { id: 'account', label: 'Account', render: () => <PartnerAccount kind="distributor" /> }
  ] }
];
/** Partner roles this phone holds a session or link for. */
export const partnerRoles = async (): Promise<string[]> => heldKinds();
