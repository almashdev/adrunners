import type { ComponentType } from 'react';
import type { RouteProps } from '../../registry';
import { StaffAcademy } from './StaffAcademy';
import { StaffAcademySection } from './StaffAcademySection';
import { StaffAcademySetup } from './StaffAcademySetup';
import { StaffAlerts } from './StaffAlerts';
import { StaffChat } from './StaffChat';
import { StaffGuide } from './StaffGuide';
import { StaffInbox } from './StaffInbox';
import { StaffIncidents } from './StaffIncidents';
import { StaffLeads } from './StaffLeads';
import { StaffLogs } from './StaffLogs';
import { StaffNotifications } from './StaffNotifications';
import { StaffPhone } from './StaffPhone';
import { StaffReviews } from './StaffReviews';
import { StaffSeo } from './StaffSeo';
import { StaffSocial } from './StaffSocial';
import { StaffUnanswered } from './StaffUnanswered';
import { StaffVisitors } from './StaffVisitors';

/** REQ-094 staff-sales area: screen file name (as in parity/staff-sales.json) -> component. */
export const STAFF_SALES_SCREENS: Record<string, ComponentType<RouteProps>> = {
  StaffAcademy, StaffAcademySection, StaffAcademySetup, StaffAlerts, StaffChat, StaffGuide, StaffInbox, StaffIncidents, StaffLeads, StaffLogs,
  StaffNotifications, StaffPhone, StaffReviews, StaffSeo, StaffSocial, StaffUnanswered, StaffVisitors
};
