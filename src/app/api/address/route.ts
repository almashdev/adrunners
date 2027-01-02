import { NextResponse } from 'next/server';
import { addressHelp } from '@/lib/address/lookup';

// The town of a postal area and place names while somebody types (src/lib/address/lookup.ts): read from memory, no database, no outside call.
export const dynamic = 'force-dynamic';
export function GET(req: Request) {
  return NextResponse.json(addressHelp(new URL(req.url).searchParams), { headers: { 'cache-control': 'public, max-age=86400', 'x-robots-tag': 'noindex' } });
}
