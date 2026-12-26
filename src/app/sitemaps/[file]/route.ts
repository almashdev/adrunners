import { fileResponse, sitemapLane } from '@almash/kit/seo';
import { ADRUNNERS } from '@/lib/seo-grid/defs';
import { gridParts } from '@/lib/seo-grid/engine';
import { CLOSED, ORIGIN } from '@/lib/seo';
import { guarded } from '@/lib/sitemap-guard';

// One file of the grid, worked out from its number (almash REQ-134). At most two are made at once: people waiting for a page go first.
export const dynamic = 'force-dynamic';
export const GET = (_req: Request, { params }: { params: Promise<{ file: string }> }): Promise<Response> => guarded(async () => {
  const { file } = await params;
  return CLOSED ? new Response('Not found', { status: 404 }) : sitemapLane(() => fileResponse(ORIGIN, gridParts(ADRUNNERS), file));
}, '/sitemaps');
