import { NextResponse } from 'next/server';
import { searchItems } from '@/features/search/items';
import { siteData } from '@/server/site';

// The public search list: pages, sign-in doors and areas. No cookies, no personal data; cached for five minutes.
export const dynamic = 'force-dynamic';

export async function GET() {
  const site = await siteData();
  return NextResponse.json({ items: searchItems(site.areas) }, { headers: { 'cache-control': 'public, max-age=300, stale-while-revalidate=600', 'x-robots-tag': 'noindex' } });
}
