import { sitemapIndex } from '@almash/kit/seo';
import { coreFiles } from '@/lib/seo-grid/engine';
import { ADRUNNERS } from '@/lib/seo-grid/defs';
import { CLOSED, ORIGIN } from '@/lib/seo';
import { guarded } from '@/lib/sitemap-guard';

// REQ-071: the indexed core of the SEO grid (every base page in Canada, its provinces and every Canadian city and
// neighbourhood with a position and a population), as files of 50,000 addresses. Computed when asked for; nothing is stored.
export const dynamic = 'force-dynamic';
export const GET = (): Promise<Response> => guarded(async () => {
  if (CLOSED) return new Response('Not found', { status: 404 });
  const files = [{ path: '/sitemaps/hubs.xml' }, ...Array.from({ length: coreFiles(ADRUNNERS) }, (_, i) => ({ path: `/sitemaps/core-${i + 1}.xml` }))];
  return new Response(sitemapIndex(ORIGIN, files), { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}, '/sitemap-grid.xml');
