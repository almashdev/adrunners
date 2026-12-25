import type { ComponentType } from 'react';
import type { RouteProps } from '../../registry';
import { StaffAccounting } from './StaffAccounting';
import { StaffAdvertiser } from './StaffAdvertiser';
import { StaffAdvertisers } from './StaffAdvertisers';
import { StaffAgents } from './StaffAgents';
import { StaffApprovals } from './StaffApprovals';
import { StaffBooking } from './StaffBooking';
import { StaffBookings } from './StaffBookings';
import { StaffBugReports } from './StaffBugReports';
import { StaffDataChecks } from './StaffDataChecks';
import { StaffDeck } from './StaffDeck';
import { StaffDisputes } from './StaffDisputes';
import { StaffDistributor } from './StaffDistributor';
import { StaffDistributors } from './StaffDistributors';
import { StaffEvidence } from './StaffEvidence';
import { StaffInvestors } from './StaffInvestors';
import { StaffLens } from './StaffLens';
import { StaffPlaces } from './StaffPlaces';
import { StaffPromos } from './StaffPromos';
import { StaffReconciliation } from './StaffReconciliation';
import { StaffReferralPartner } from './StaffReferralPartner';
import { StaffReferralPartners } from './StaffReferralPartners';
import { StaffReplyChannels } from './StaffReplyChannels';
import { StaffRuns } from './StaffRuns';
import { StaffSelfHealing } from './StaffSelfHealing';
import { StaffSettings } from './StaffSettings';
import { StaffTerms } from './StaffTerms';
import { StaffTodos } from './StaffTodos';

/** REQ-094 staff-ops area: screen file name -> component (the names used in parity/staff-ops.json). */
export const STAFF_OPS_SCREENS: Record<string, ComponentType<RouteProps>> = { StaffAccounting, StaffAdvertiser, StaffAdvertisers, StaffAgents, StaffApprovals, StaffBooking, StaffBookings, StaffBugReports, StaffDataChecks, StaffDeck, StaffDisputes, StaffDistributor, StaffDistributors, StaffEvidence,
  StaffInvestors, StaffLens, StaffPlaces, StaffPromos, StaffReconciliation, StaffReferralPartner, StaffReferralPartners, StaffReplyChannels, StaffRuns, StaffSelfHealing, StaffSettings, StaffTerms, StaffTodos };
