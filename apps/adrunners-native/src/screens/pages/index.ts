import type { ComponentType } from 'react';
import type { RouteProps } from '../registry';
import { PersonScreen } from './PersonScreen';
import { StaffMyPage } from './StaffMyPage';
import { StaffPages } from './StaffPages';

/** Staff pages (REQ-115): screen file name -> component (the names used in parity/pages.json). */
export const PAGES_SCREENS: Record<string, ComponentType<RouteProps>> = { PersonScreen, StaffMyPage, StaffPages };
