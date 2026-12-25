import type { SiteSeo } from '@almash/kit/seo';
import { originFrom } from './domain';

// One SEO configuration for the site. The address comes from src/lib/domain.ts (one setting, SITE_DOMAIN).
export const ORIGIN = originFrom({ SITE_DOMAIN: process.env.SITE_DOMAIN, APP_URL: process.env.APP_URL, APP_ENV: process.env.APP_ENV });
export const seo: SiteSeo = { origin: ORIGIN, name: 'AdRunners', titleSuffix: ' | AdRunners', locale: 'en-CA', defaultImage: '/og', logo: '/icon.svg' };
export const SITE_TITLE = 'AdRunners | Door Hanger Printing & Distribution in the GTA';
export const SITE_DESCRIPTION = 'High-quality door hanger printing and reliable neighbourhood distribution in the Greater Toronto Area. We put your business in front of real households.';
/** Staging and previews are closed to crawlers. */
export const CLOSED = (process.env.APP_ENV ?? '') === 'staging';
