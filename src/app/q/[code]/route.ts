import { onColour } from '@/features/design/colour';
import { setting } from '@/lib/site-types';
import { scan } from '@/server/results';
import { siteData } from '@/server/site';

export const dynamic = 'force-dynamic';
const H = { 'cache-control': 'no-store', 'x-robots-tag': 'noindex', 'referrer-policy': 'no-referrer' };
const esc = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// The QR code on a door hanger (0089). Counts the scan, then goes to the address the advertiser set (checked again by the
// database on every scan) or to their campaign page. No address yet: a short page with the business name, never an error.
async function go(req: Request, { params }: { params: Promise<{ code: string }> }): Promise<Response> {
  const s = await scan(req, (await params).code.toLowerCase()).catch(() => null);
  if (s?.slug && !s.url) return new Response(null, { status: 302, headers: { ...H, location: `/c/${s.slug}` } });
  if (s?.url) return new Response(null, { status: 302, headers: { ...H, location: s.url } });
  const site = await siteData().catch(() => null), bg = '#125C8C', name = s?.business;
  const title = name ? `${name} is getting this page ready` : 'This code leads nowhere yet';
  const text = name ? 'Their link is not set up yet. Look on the piece you scanned for a phone number, or try again soon.' : 'The offer may have ended. Look on the piece you scanned for a phone number or a web address.';
  return new Response(`<!doctype html><html lang="en-CA"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title>
<style>body{margin:0;font:400 17px/1.55 system-ui,sans-serif;color:#0d0d0d;background:#f5f3ee;display:grid;place-items:center;min-height:100dvh}main{max-width:26rem;padding:24px;text-align:center}h1{font-size:28px;line-height:1.2;margin:0 0 12px;letter-spacing:-.02em}p{margin:0 0 24px;color:#55504b}a{display:inline-flex;align-items:center;min-height:48px;padding:0 22px;border-radius:12px;background:${bg};color:${onColour(bg)};font-weight:600;text-decoration:none}</style></head>
<body><main><h1>${esc(title)}</h1><p>${text}</p><a href="${esc(site ? setting(site, 'site_origin') : '') || '/'}">What is AdRunners?</a></main></body></html>`,
    { status: s ? 200 : 404, headers: { ...H, 'content-type': 'text/html; charset=utf-8' } });
}
export const GET = go;
export const HEAD = go;
