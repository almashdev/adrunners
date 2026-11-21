import { NextResponse } from 'next/server';
import { publicEnv } from '@/lib/public-env';

// The public keys the browser needs, read from the server's environment on every request (never at build time).
// Public by design: a site key and a publishable key are meant to be seen. Short cache so a rotation shows within minutes.
export const dynamic = 'force-dynamic';

export function GET() {
  const e = publicEnv();
  return NextResponse.json({ turnstileSiteKey: e.turnstileSiteKey, stripePublishableKey: e.stripePublishableKey },
    { headers: { 'cache-control': 'public, max-age=60, stale-while-revalidate=300', 'x-robots-tag': 'noindex' } });
}
