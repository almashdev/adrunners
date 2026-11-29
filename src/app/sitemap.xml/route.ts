import { urlset } from '@almash/kit/seo';
import { CLOSED, ORIGIN } from '@/lib/seo';
import { sitemapUrls } from '@/server/sitemap';
import { guarded } from '@/lib/sitemap-guard';

export const dynamic = 'force-dynamic';
export const GET = () => guarded(async () => {
  if (CLOSED) return new Response('Not found', { status: 404 });
  return new Response(urlset(ORIGIN, await sitemapUrls()), { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}, '/sitemap.xml');
