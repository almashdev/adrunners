import { NextResponse, type NextRequest } from 'next/server';
import { createShield, crossSiteWriteRefused, shieldResponse, unusedFrameworkPath } from '@almash/kit/security';

// Before every page and route: the bot shield (blocked crawlers, no crawler in the portals), the cross-site write
// guard, and a per-request nonce for the content security policy. Signed senders (/internal, webhooks, one-click
// unsubscribe) check their own signatures.
const { shield } = createShield({ portalSegments: ['staff', 'sso', 'my-request', 'unsubscribe', 'account', 'auth', 'sign-in', 'sign-up', 'reset-password', 'pay', 'my-partner', 'my-statement', 'print-job', 'my-routes', 'r', 'q'] });
// a route's photos and map (0084), for its distributor, staff and the advertiser
const ROUTE_FILE = /^\/(my-routes\/[^/]+\/file|my-request\/[^/]+\/delivery|api\/route-file)\//;
const TURNSTILE = 'https://challenges.cloudflare.com';

export function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname;
  if (unusedFrameworkPath(path)) return new NextResponse('Not found', { status: 404 });
  const verdict = shield(req.method, req.url, req.headers.get('user-agent'));
  if (verdict.kind !== 'pass') return shieldResponse(verdict, {});
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? req.nextUrl.host;
  if (crossSiteWriteRefused(req.method, `https://${host}${path}`, req.headers.get('origin'), req.headers.get('sec-fetch-site'))) {
    return new NextResponse('This form was sent from another website, so it was not accepted. Open the site and try again.', { status: 403 });
  }
  // Uploaded files carry their own stricter policy (no scripts at all, sandboxed); the page policy must not replace it.
  if ((path.startsWith('/api/artwork/') || path.startsWith('/api/print-job/') || path.startsWith('/api/staff/print-photo/') || path.startsWith('/area-map/') || ROUTE_FILE.test(path) || /^\/c\/[^/]+\/[^/]+$/.test(path)) && req.method === 'GET') {
    const res = NextResponse.next();
    res.headers.set('content-security-policy', "default-src 'none'; sandbox");
    return res;
  }
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const dev = process.env.NODE_ENV === 'development';
  const pay = path.startsWith('/pay/');
  // the card page alone loads Airwallex's Drop-in (script, secure frame and API) when Airwallex is the processor (production's default)
  const awx = pay && (process.env.PAYMENTS_PROVIDER ?? (process.env.NODE_ENV === 'production' ? 'airwallex' : '')) === 'airwallex' ? ' https://*.airwallex.com' : '';
  const csp = [
    "default-src 'self'", `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''} ${TURNSTILE}${awx}`, "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https:", "font-src 'self'", `connect-src 'self'${awx}`, `frame-src ${TURNSTILE}${awx}`, "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'"
  ].join('; ');
  const h = new Headers(req.headers);
  h.set('x-nonce', nonce);
  h.set('x-path', path); // the page asked for, set here (never taken from the request) for the academy gate in the staff layout
  h.set('content-security-policy', csp);
  const res = NextResponse.next({ request: { headers: h } });
  res.headers.set('content-security-policy', csp);
  return res;
}

export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|ico|txt|xml|webmanifest)$).*)'] };
