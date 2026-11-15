import { areaMapResponse } from '@/server/area-map';

export const dynamic = 'force-dynamic';

// The coverage map of an active area (Admin, Settings, Areas). Anything else is a 404.
export async function GET(_req: Request, ctx: { params: Promise<{ slug: string }> }) {
  return areaMapResponse((await ctx.params).slug);
}
