import { env } from '@/lib/env';
import { assetLinks } from '@/features/mobile/app-links';

export const dynamic = 'force-dynamic';
export function GET() {
  const body = assetLinks(env.androidCertSha256);
  return body ? Response.json(body, { headers: { 'cache-control': 'public, max-age=3600' } }) : new Response('Not found', { status: 404 });
}
