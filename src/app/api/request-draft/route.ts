import { saveDraft } from '@/server/request-draft';

export const dynamic = 'force-dynamic';
export const POST = (req: Request) => saveDraft(req);
