import type { ComponentType } from 'react';
import type { RouteProps } from '../registry';

/** REQ-094 site area: screen file name -> component (the names used in parity/site.json). */
export const SITE_SCREENS: Record<string, ComponentType<RouteProps>> = {};
