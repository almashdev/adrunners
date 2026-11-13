import { internalApi } from '@/server/internal';

export const dynamic = 'force-dynamic';
export const GET = (req: Request) => internalApi(req);
export const POST = GET;
