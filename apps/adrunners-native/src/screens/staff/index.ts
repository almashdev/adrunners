import type { ComponentType } from 'react';
import type { RouteProps } from '../registry';
import { StaffHome } from './StaffHome';

/** REQ-094 staff area: screen file name -> component (the names used in parity/staff.json). */
export const STAFF_SCREENS: Record<string, ComponentType<RouteProps>> = { StaffHome };
