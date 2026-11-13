import { captureForm } from '@/server/capture';

export const dynamic = 'force-dynamic';
export const POST = (req: Request) => captureForm(req);
