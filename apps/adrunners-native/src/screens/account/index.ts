import type { ComponentType } from 'react';
import type { RouteProps } from '../registry';

/** REQ-094 account area: screen file name -> component (the names used in parity/account.json). */
export const ACCOUNT_SCREENS: Record<string, ComponentType<RouteProps>> = {};
