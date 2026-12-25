import { currentStaff } from '@/server/staff';
import { myPhoto } from '@/server/staff-pages';

// The person's own photo in the editor, before the page is live too.
export const dynamic = 'force-dynamic';
export async function GET() {
  const staff = await currentStaff();
  return staff ? myPhoto(staff).catch(() => new Response('Not found', { status: 404 })) : new Response('Not found', { status: 404 });
}
