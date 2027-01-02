import { setting } from '@/lib/site-types';
import { calendarDownload } from '@/server/calendar';
import { callPage } from '@/server/calls';
import { siteData } from '@/server/site';

// "Add to calendar" of a booked call, for the person who holds the link. 404 when no call is booked.
export const dynamic = 'force-dynamic';
export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }): Promise<Response> {
  const { token } = await ctx.params, p = await callPage(token).catch(() => null);
  if (!p?.call) return new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });
  const site = await siteData();
  return calendarDownload({ key: `call:${p.call.id}`, starts: p.call.starts_at, ends: p.call.ends_at, title: 'Call with AdRunners', about: 'We call you. Change or cancel it on your page:' }, `${setting(site, 'site_origin')}/call/${token}`, site);
}
