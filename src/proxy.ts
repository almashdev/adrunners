import { NextResponse, type NextRequest } from 'next/server';
import { createShield, crossSiteWriteRefused, shieldResponse, unusedFrameworkPath } from '@almash/kit/security';

// Before every page and route: the bot shield (blocked crawlers, no crawler in the portals), the cross-site write
// guard, and a per-request nonce for the content security policy. Signed senders (/internal, webhooks, one-click
// unsubscribe) check their own signatures.
const { shield } = createShield({ portalSegments: ['staff', 'sso', 'my-request', 'unsubscribe', 'account', 'auth', 'sign-in', 'sign-up', 'reset-password', 'pay'] });
const TURNSTILE = 'https://challenges.cloudflare.com';
// The card page loads the payment provider's own card frame; no other page may.
// hotfix 3420 (reference platform, Nov 23): Stripe.js starts its Payment Element frames on *.js.stripe.com and Link's come from link.com
const STRIPE = { script: 'https://js.stripe.com https://*.js.stripe.com', frames: 'https://js.stripe.com https://*.js.stripe.com https://hooks.stripe.com https://link.com https://*.link.com', api: 'https://api.stripe.com https://link.com https://*.link.com' };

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
  if ((path.startsWith('/api/artwork/') || path.startsWith('/area-map/')) && req.method === 'GET') {
    const res = NextResponse.next();
    res.headers.set('content-security-policy', "default-src 'none'; sandbox");
    return res;
  }
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const dev = process.env.NODE_ENV === 'development';
  const pay = path.startsWith('/pay/');
  // the card processor seam: HelcimPay.js (script, modal and API) on the card page when Helcim is the processor
  const helcim = pay && process.env.PAYMENTS_PROVIDER === 'helcim' ? ' https://secure.helcim.app' : '';
  const csp = [
    "default-src 'self'", `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''} ${TURNSTILE}${pay ? ` ${STRIPE.script}` : ''}${helcim}`, "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https:", "font-src 'self'", `connect-src 'self'${pay ? ` ${STRIPE.api}` : ''}${helcim}`, `frame-src ${TURNSTILE}${pay ? ` ${STRIPE.frames}` : ''}${helcim}`, "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'"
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
