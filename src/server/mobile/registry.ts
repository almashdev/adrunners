import type { MobileModule } from './ctx';
import { accountModule } from './account';
import { glanceModule } from './glance';
import { pagesModule } from './pages';
import { partnerModule } from './partner';
import { resultsModule } from './results';
import { seoModule } from './seo';
import { siteModule } from './site';
import { staffModule } from './staff';
import { staffOpsModule } from './staff-ops';
import { staffSalesModule } from './staff-sales';
import { voiceModule } from './voice';

/** Modules tried in order after the core routes in src/server/mobile.ts. */
export const MODULES: readonly MobileModule[] = [glanceModule, siteModule, seoModule, accountModule, partnerModule, staffModule, staffSalesModule, staffOpsModule, resultsModule, voiceModule, pagesModule];
