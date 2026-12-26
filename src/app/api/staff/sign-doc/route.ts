import { signDocs } from '@/server/sign-docs';
import { staffOf } from '@/server/staff-request';

// Documents to sign (kit sign-docs): GET ?q= finds who signs, POST uploads a PDF. The database checks the role.
export const dynamic = 'force-dynamic';
export const GET = async (req: Request) => signDocs.staffList(req, await staffOf(req));
export const POST = GET;
