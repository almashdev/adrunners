import { receiptFile } from '@/server/expenses';
import { currentStaff } from '@/server/staff';

export const dynamic = 'force-dynamic';
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const staff = await currentStaff();
  return staff ? receiptFile(staff, (await params).id) : new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });
}
