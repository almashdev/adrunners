import type { NextConfig } from 'next';
import { SCHEMA_MARKER } from './src/lib/schema-marker';

// Owner rule 2026-11-13: no Vercel and no Cloudflare Workers. One standalone Node server in this business's container on
// the Almash server, behind Caddy; Cloudflare is DNS and proxy only (docs/hosting/README.md).
// The SEO grid reads the world place files at run time (src/lib/seo-grid/places.ts), so the standalone build must carry them.
const PLACES = ['./node_modules/@almash/kit/data/world-places/*', './node_modules/@almash/kit/data/place-data/*'];
const GRID = ['/advertise', '/advertise/[...slug]', '/schedule', '/schedule/[...slug]', '/campaign', '/campaign/[...slug]', '/compare', '/compare/[...slug]', '/for', '/for/[...slug]', '/in', '/in/[...slug]', '/sitemap-grid.xml', '/sitemaps/[file]'];

const config: NextConfig = {
  output: 'standalone',
  outputFileTracingIncludes: Object.fromEntries(GRID.map((r) => [r, PLACES])),
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: ['@almash/kit'],
  // The image optimizer path stays closed: images are sized at upload and served as they are.
  images: { unoptimized: true },
  // the styles travel in the page (about 20 KB): on a phone the first paint then waits for one answer, not four
  experimental: { inlineCss: true },
  // the Search Console and Bing verification slot (kit 0.1.7)
  async rewrites() {
    return [
      { source: '/:file(google[0-9a-z]+\\.html)', destination: '/api/site-verification/:file' },
      { source: '/BingSiteAuth.xml', destination: '/api/site-verification/BingSiteAuth.xml' }
    ];
  },
  async headers() {
    return [{ source: '/:path*', headers: [
      { key: 'x-almash-schema', value: SCHEMA_MARKER }, { key: 'x-almash-contract', value: 'v1' },
      { key: 'strict-transport-security', value: 'max-age=31536000; includeSubDomains' }, { key: 'x-content-type-options', value: 'nosniff' },
      { key: 'referrer-policy', value: 'strict-origin-when-cross-origin' }, { key: 'x-frame-options', value: 'DENY' },
      { key: 'permissions-policy', value: 'camera=(), microphone=(self), geolocation=()' }
    ] },
    // the microphone is for the Speak buttons (REQ-112, REQ-150): the staff portal, the request form, a problem report and the routes. The
    // rule is for the whole site because a page opened from another page keeps the rule of the first one; the browser asks the person each time
    // the distributor's page (0086) stamps a photo with its place when the phone allows it
    { source: '/my-routes/:path*', headers: [{ key: 'permissions-policy', value: 'camera=(self), microphone=(self), geolocation=(self)' }, { key: 'referrer-policy', value: 'same-origin' }, { key: 'x-robots-tag', value: 'noindex, nofollow' }] },
    // the signer's page (0111): the private link never leaves in a referrer
    { source: '/sign/:path*', headers: [{ key: 'referrer-policy', value: 'same-origin' }, { key: 'x-robots-tag', value: 'noindex, nofollow' }] },
    { source: '/(staff|sso|api|internal)/:path*', headers: [{ key: 'x-robots-tag', value: 'noindex, nofollow' }, { key: 'cache-control', value: 'no-store' }] }];
  }
};
export default config;
