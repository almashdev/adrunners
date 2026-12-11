import type { ComponentType } from 'react';
import type { RouteProps } from '../registry';
import { StaffHome } from './StaffHome';
import { STAFF_OPS_SCREENS } from './ops';
import { STAFF_SALES_SCREENS } from './sales/index';

/** REQ-094 staff area: screen file name -> component (the names used in parity/staff.json). */
export const STAFF_SCREENS: Record<string, ComponentType<RouteProps>> = { StaffHome, ...STAFF_SALES_SCREENS, ...STAFF_OPS_SCREENS };
