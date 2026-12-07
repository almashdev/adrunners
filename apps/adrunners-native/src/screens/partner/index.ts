import type { ComponentType } from 'react';
import type { RouteProps } from '../registry';

/** REQ-094 partner area: screen file name -> component (the names used in parity/partner.json). */
export const PARTNER_SCREENS: Record<string, ComponentType<RouteProps>> = {};
