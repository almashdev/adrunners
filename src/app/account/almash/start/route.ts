import { almashStart } from '@/server/almash-login';

export const dynamic = 'force-dynamic';
// "Sign in with Almash" (REQ-114): a state and nonce in a short cookie, then off to the Almash hub.
export const GET = (req: Request) => almashStart(req);
