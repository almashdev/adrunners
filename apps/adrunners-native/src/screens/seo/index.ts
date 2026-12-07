import type { ComponentType } from 'react';
import type { RouteProps } from '../registry';

/** REQ-094 seo area: screen file name -> component (the names used in parity/seo.json). */
export const SEO_SCREENS: Record<string, ComponentType<RouteProps>> = {};
