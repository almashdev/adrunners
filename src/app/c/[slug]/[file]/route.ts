import { pagePicture } from '@/server/results';

export const dynamic = 'force-dynamic';
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string; file: string }> }) {
  const { slug, file } = await params;
  return pagePicture(slug, file);
}
