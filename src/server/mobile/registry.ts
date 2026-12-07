import type { MobileModule } from './ctx';
import { accountModule } from './account';
import { partnerModule } from './partner';
import { seoModule } from './seo';
import { siteModule } from './site';
import { staffModule } from './staff';

/** Modules tried in order after the core routes in src/server/mobile.ts. */
export const MODULES: readonly MobileModule[] = [siteModule, seoModule, accountModule, partnerModule, staffModule];
