import brand from '../brand.json';

// The one place the app knows its name and domain (it may change: scripts/set-domain.mjs). brand.json also feeds app.config.js.
export const BRAND = { name: brand.name, domain: brand.domain, site: (brand as { site?: string }).site ?? `https://${brand.domain}`, scheme: brand.scheme, buildHeader: brand.buildHeader, color: brand.color } as const;
/** A site path as a full address on the brand's own site. */
export const siteUrl = (path: string) => `${BRAND.site}${path.startsWith('/') ? path : `/${path}`}`;
