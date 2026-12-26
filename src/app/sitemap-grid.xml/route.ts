import { indexResponse, sitemapLane } from '@almash/kit/seo';
import { gridParts } from '@/lib/seo-grid/engine';
import { ADRUNNERS } from '@/lib/seo-grid/defs';
import { CLOSED, ORIGIN } from '@/lib/seo';
import { guarded } from '@/lib/sitemap-guard';

// Every page of the SEO grid (almash REQ-134) as files of 50,000 addresses, the strongest first. Computed when asked for; nothing is stored.
export const dynamic = 'force-dynamic';
export const GET = (): Promise<Response> => guarded(async () => (CLOSED ? new Response('Not found', { status: 404 }) : sitemapLane(() => indexResponse(ORIGIN, gridParts(ADRUNNERS)))), '/sitemap-grid.xml');
