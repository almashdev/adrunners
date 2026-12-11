import type { ComponentType } from 'react';
import type { RouteProps } from '../registry';
import { StaffHome } from './StaffHome';
import { STAFF_OPS_SCREENS } from './ops';

/** REQ-094 staff area: screen file name -> component (the names used in parity/staff.json). */
export const STAFF_SCREENS: Record<string, ComponentType<RouteProps>> = { StaffHome, ...STAFF_OPS_SCREENS };
