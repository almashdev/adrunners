import { almashCallback } from '@/server/almash-login';

export const dynamic = 'force-dynamic';
// The hub sends the browser back here with a one-time code, or a reason nobody was signed in (shown on /sign-in).
export const GET = (req: Request) => almashCallback(req);
