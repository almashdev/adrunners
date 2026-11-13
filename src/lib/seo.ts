import type { SiteSeo } from '@almash/kit/seo';

// One SEO configuration for the site. The origin can be set per environment (staging); the default is the live domain.
export const ORIGIN = (process.env.APP_URL ?? 'https://adrunners.ca').replace(/\/$/, '');
export const seo: SiteSeo = { origin: ORIGIN, name: 'AdRunners', titleSuffix: ' | AdRunners', locale: 'en-CA', defaultImage: '/og', logo: '/icon.svg' };
export const SITE_TITLE = 'AdRunners | Door Hanger Printing & Distribution in the GTA';
export const SITE_DESCRIPTION = 'High-quality door hanger printing and reliable neighbourhood distribution in the Greater Toronto Area. We put your business in front of real households.';
/** Staging and previews are closed to crawlers. */
export const CLOSED = (process.env.APP_ENV ?? '') === 'staging';
