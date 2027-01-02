import { robotsTxt } from '@almash/kit/seo';
import { CLOSED, ORIGIN } from '@/lib/seo';

export const dynamic = 'force-dynamic';
// Portals, sign-in, the API and per-person pages are closed; staging is closed entirely.
export function GET() {
  return new Response(robotsTxt({ origin: ORIGIN, closed: CLOSED, sitemaps: ['/sitemap.xml', '/sitemap-grid.xml'], privatePaths: ['/staff', '/investor', '/sso', '/api', '/internal', '/my-request', '/review', '/unsubscribe', '/account', '/auth', '/sign-in', '/sign-up', '/reset-password', '/pay', '/invoice/', '/gift-cards/', '/my-partner', '/my-statement', '/print-job', '/sign/', '/my-routes', '/r/', '/q/', '/waitlist', '/call'] }), { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}
