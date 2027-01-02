import type { ComponentType } from 'react';
import type { RouteProps } from '../registry';
import { CallScreen } from './CallScreen';
import { CampaignScreen } from './CampaignScreen';
import { DesignScreen } from './DesignScreen';
import { RunNewsScreen } from './RunNewsScreen';
import { WaitlistScreen } from './WaitlistScreen';

/** Results area: screen file name -> component (the names used in parity/results.json). */
export const RESULTS_SCREENS: Record<string, ComponentType<RouteProps>> = { CallScreen, CampaignScreen, DesignScreen, RunNewsScreen, WaitlistScreen };
