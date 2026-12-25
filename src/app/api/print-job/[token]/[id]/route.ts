import { printFile } from '@/server/print-job';

export const dynamic = 'force-dynamic';
// One print file, for the printer who holds the order's link, while the order is open.
export async function GET(req: Request, ctx: { params: Promise<{ token: string; id: string }> }) {
  const { token, id } = await ctx.params;
  return printFile(token, id, req.headers);
}
