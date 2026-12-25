import brand from '../brand.json';

// The one place the app knows its name and domain (it may change: scripts/set-domain.mjs). brand.json also feeds app.config.js.
export const BRAND = { name: brand.name, domain: brand.domain, site: (brand as { site?: string }).site ?? `https://${brand.domain}`, scheme: brand.scheme, buildHeader: brand.buildHeader, color: brand.color } as const;
/** Shown in place of a link or a code while the site has no web address of its own (the server's ADDRESS_SOON, src/lib/site-types.ts). */
export const ADDRESS_SOON = 'Our web address is being set up. Links and codes come back when it is ready.';
/** A site path as a full address on the brand's own site. */
export const siteUrl = (path: string) => `${BRAND.site}${path.startsWith('/') ? path : `/${path}`}`;
