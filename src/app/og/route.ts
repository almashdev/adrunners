import { ogSvg } from '@almash/kit/seo';

export const dynamic = 'force-dynamic';
// The share image: the page title on the AdRunners colours. The title is capped and escaped by the kit.
export function GET(req: Request) {
  const title = (new URL(req.url).searchParams.get('title') ?? 'Door Hanger Printing & Distribution in the GTA').slice(0, 120);
  return new Response(ogSvg({ title, kicker: 'adrunners.ca', brand: 'AdRunners', style: { background: '#0d0d0d', foreground: '#ffffff', accent: '#2B92D9' } }),
    { headers: { 'content-type': 'image/svg+xml; charset=utf-8', 'cache-control': 'public, max-age=86400', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'" } });
}
