import type { ComponentType } from 'react';
import type { RouteProps } from '../registry';
import { CampaignScreen } from './CampaignScreen';
import { DesignScreen } from './DesignScreen';
import { WaitlistScreen } from './WaitlistScreen';

/** Results area: screen file name -> component (the names used in parity/results.json). */
export const RESULTS_SCREENS: Record<string, ComponentType<RouteProps>> = { CampaignScreen, DesignScreen, WaitlistScreen };
