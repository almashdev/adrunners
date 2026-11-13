// Container health: the process is up. /api/health is the full check (database and schema).
export const dynamic = 'force-dynamic';
export const GET = () => new Response('ok', { headers: { 'content-type': 'text/plain', 'cache-control': 'no-store' } });
