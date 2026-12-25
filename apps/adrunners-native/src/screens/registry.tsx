import type { ComponentType } from 'react';
import { PageScreen } from './PageScreen';
import { SITE_SCREENS } from './site/index';
import { SEO_SCREENS } from './seo/index';
import { ACCOUNT_SCREENS } from './account/index';
import { PARTNER_SCREENS } from './partner/index';
import { RESULTS_SCREENS } from './results/index';
import { PAGES_SCREENS } from './pages/index';
import { STAFF_SCREENS } from './staff/index';

export interface RouteProps { path: string; params: Record<string, string> }
/** Screen file name (the value in parity.json) -> component. One index file per area, so areas never edit the same lines. */
export const SCREENS: Record<string, ComponentType<RouteProps>> = {
  PageScreen,
  ...SITE_SCREENS, ...SEO_SCREENS, ...ACCOUNT_SCREENS, ...PARTNER_SCREENS, ...RESULTS_SCREENS, ...PAGES_SCREENS, ...STAFF_SCREENS
};
