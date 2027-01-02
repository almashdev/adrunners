import type { ComponentType } from 'react';
import type { RouteProps } from '../registry';
import { InvestorDocuments } from './InvestorDocuments';
import { InvestorHome } from './InvestorHome';
import { InvestorLink } from './InvestorLink';
import { InvestorSignIn } from './InvestorSignIn';
import { InvestorUpdates } from './InvestorUpdates';
import { DistributorStatement } from './DistributorStatement';
import { DistributorStatementHome } from './DistributorStatementHome';
import { DistributorRoutes } from './DistributorRoutes';
import { DistributorRoutesHome } from './DistributorRoutesHome';
import { PrintJob } from './PrintJob';
import { ReferralPartner } from './ReferralPartner';

/** REQ-094 partner area: screen file name -> component (the names used in parity/partner.json). */
export const PARTNER_SCREENS: Record<string, ComponentType<RouteProps>> = { InvestorHome, InvestorDocuments, InvestorUpdates, InvestorSignIn, InvestorLink, ReferralPartner, DistributorStatement, DistributorStatementHome, DistributorRoutes, DistributorRoutesHome, PrintJob };
