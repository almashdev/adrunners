import { NextResponse, type NextRequest } from 'next/server';
import { HANDLE_RE, pageRefCookie } from '@almash/kit/personal-page/model';
import { createShield, crossSiteWriteRefused, shieldResponse, unusedFrameworkPath } from '@almash/kit/security';
import { foreignHost } from '@/features/staff-pages/model';
import { DEFAULT_DOMAIN, SITE_DOMAIN } from '@/lib/domain';
import { ORIGIN } from '@/lib/seo';
import { pageRoute } from '@/server/page-host';

// Before every page and route: the bot shield (blocked crawlers, no crawler in the portals), the cross-site write
// guard, and a per-request nonce for the content security policy. Signed senders (/internal, webhooks, one-click
// unsubscribe) check their own signatures.
const { shield } = createShield({ portalSegments: ['staff', 'sso', 'my-request', 'unsubscribe', 'account', 'auth', 'sign-in', 'sign-up', 'reset-password', 'pay', 'invoice', 'my-partner', 'my-statement', 'print-job', 'sign', 'my-routes', 'r', 'q', 'call'] });
// a route's photos and map (0086), for its distributor, staff and the advertiser
const ROUTE_FILE = /^\/(my-routes\/[^/]+\/file|my-request\/[^/]+\/delivery|api\/route-file)\//;
// the PDF of a document to sign (0111, 0147), for its signer and for staff
const SIGN_FILE = /^\/api\/(sign|staff\/sign-doc)\/[0-9a-f-]+$/;
const TURNSTILE = 'https://challenges.cloudflare.com';
// this site's own names: never looked up as somebody's own domain (0088)
const OURS = [SITE_DOMAIN, DEFAULT_DOMAIN, new URL(ORIGIN).hostname];
const PAGE_PHOTO = /^\/p\/[^/]+\/photo\/[^/]+$/;

/** What a sales person's own domain answers: their page at /, its photo, and nothing else of this site. Every other address goes to
 *  the same address on this site, with the page named so the visit still counts. Null: this host is nobody's page. */
async function ownDomain(req: NextRequest, host: string): Promise<{ answer: Response } | { page: string } | null> {
  let handle: string | null;
  // no answer about a name that is not ours: say so, so Caddy and the visitor try again, and never show another site there
  try { handle = (await pageRoute(host)).handle; } catch { return { answer: new NextResponse('Back in a moment. Try again.', { status: 503, headers: { 'retry-after': '30' } }) }; }
  if (!handle) return null;
  const path = req.nextUrl.pathname;
  if (path === '/' || (PAGE_PHOTO.test(path) && path.startsWith(`/p/${handle}/`))) return { page: handle };
  if (path === `/p/${handle}`) return { answer: NextResponse.redirect(`https://${host}/`, 308) };
  if (req.method !== 'GET' && req.method !== 'HEAD') return { answer: new NextResponse('Not found', { status: 404 }) };
  const to = new URL(path, ORIGIN);
  to.searchParams.set('via', handle);
  return { answer: NextResponse.redirect(to, 307) };
}

export async function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname;
  // Caddy's question about a name and the health checks come from inside, on whatever name the caller used
  const other = path.startsWith('/internal/') || path === '/healthz' || path.startsWith('/api/health') ? null : foreignHost(req.headers.get('host'), OURS);
  const own = other ? await ownDomain(req, other) : null;
  if (own && 'answer' in own) return own.answer;
  if (unusedFrameworkPath(path)) return new NextResponse('Not found', { status: 404 });
  const verdict = shield(req.method, req.url, req.headers.get('user-agent'));
  if (verdict.kind !== 'pass') return shieldResponse(verdict, {});
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? req.nextUrl.host;
  if (crossSiteWriteRefused(req.method, `https://${host}${path}`, req.headers.get('origin'), req.headers.get('sec-fetch-site'))) {
    return new NextResponse('This form was sent from another website, so it was not accepted. Open the site and try again.', { status: 403 });
  }
  // Uploaded files carry their own stricter policy (no scripts at all, sandboxed); the page policy must not replace it.
  if ((path.startsWith('/api/artwork/') || path.startsWith('/api/print-job/') || path.startsWith('/api/staff/print-photo/') || SIGN_FILE.test(path) || path.startsWith('/area-map/') || ROUTE_FILE.test(path) || PAGE_PHOTO.test(path) || /^\/c\/[^/]+\/[^/]+$/.test(path)) && req.method === 'GET') {
    const res = NextResponse.next();
    res.headers.set('content-security-policy', "default-src 'none'; sandbox");
    return res;
  }
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const dev = process.env.NODE_ENV === 'development';
  const pay = path.startsWith('/pay/');
  // the card page alone loads Airwallex's Drop-in (script, secure frame and API) when Airwallex is the processor (production's default)
  const awx = pay && (process.env.PAYMENTS_PROVIDER ?? (process.env.NODE_ENV === 'production' ? 'airwallex' : '')) === 'airwallex' ? ' https://*.airwallex.com' : '';
  // the PDF pages: pdf.js reads some scanned pictures (JPEG 2000) with WebAssembly. Without it such a page shows blank.
  const wasm = /^\/((sign|vendor\/pdfjs)\/|staff\/documents(\/|$)|staff\/supplier-prices)/.test(path) ? " 'wasm-unsafe-eval'" : '';
  const csp = [
    "default-src 'self'", `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''} ${TURNSTILE}${awx}${wasm}`, "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:", "worker-src 'self'", "font-src 'self'", `connect-src 'self'${awx}`, `frame-src ${TURNSTILE}${awx}`, "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'"
  ].join('; ');
  const h = new Headers(req.headers);
  h.set('x-nonce', nonce);
  h.set('x-path', path); // the page asked for, set here (never taken from the request) for the academy gate in the staff layout
  h.set('content-security-policy', csp);
  if (own) {
    const res = NextResponse.rewrite(new URL(`/own-page/${own.page}`, req.url), { request: { headers: h } });
    res.headers.set('content-security-policy', csp);
    return res;
  }
  // the page behind an own domain has no address of its own on this site
  if (path === '/own-page' || path.startsWith('/own-page/')) return new NextResponse('Not found', { status: 404 });
  const res = NextResponse.next({ request: { headers: h } });
  res.headers.set('content-security-policy', csp);
  // a visit to a staff page, or from one on its own domain (?via=): the next form this visitor sends is that person's
  const from = /^\/p\/([^/]+)$/.exec(path)?.[1] ?? req.nextUrl.searchParams.get('via') ?? '';
  const visit = req.method === 'GET' && HANDLE_RE.test(from) ? await pageRoute(null, from).catch(() => null) : null;
  if (visit?.via) res.headers.append('set-cookie', pageRefCookie(visit.via, visit.ref_days));
  return res;
}

export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|ico|txt|xml|webmanifest)$).*)'] };
