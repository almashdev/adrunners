import { env } from '@/lib/env';
import { appleAssociation } from '@/features/mobile/app-links';

export const dynamic = 'force-dynamic';
export function GET() {
  const body = appleAssociation(env.appleTeamId);
  return body ? Response.json(body, { headers: { 'cache-control': 'public, max-age=3600' } }) : new Response('Not found', { status: 404 });
}
