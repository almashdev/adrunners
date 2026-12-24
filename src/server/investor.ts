import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { investorCookie, investorFeed, investorLibrary, investorMe, investorNoticesRead, type FeedItem, type InvestorDeps, type InvestorMe, type Library } from '@almash/kit/investor';
import type { DeckUpdate } from '@almash/kit/learn';
import updates from '@/content/deck-updates.json';
import { rpc } from '@/server/db';
import { env, SLUG } from '@/lib/env';
import { SITE_DOMAIN } from '@/lib/domain';
import { ORIGIN } from '@/lib/seo';
import { BRAND } from '@/emails/theme';
import { requireLearnAdmin } from '@/features/learn/server';

// The investor portal (kit investor; reference platform release 50, 4300 and 4301): AdRunners's own documents and
// release notes only. The database decides everything through app.investor(p_name, p).
export const BUSINESS = BRAND.name;
const SISTERS = ['CarmaCars', 'Ajar', 'EJAR', 'Boook', 'BuyBack', 'CleanGuys', 'Clean Guys', 'TokenRocket', 'PiggyBank', 'Zillions', 'AdRunners', 'Almash'].filter((b) => b !== BRAND.name);
let deps: InvestorDeps | null = null;
export function investorDeps(): InvestorDeps {
  deps ??= {
    slug: SLUG, base: '/investor', secure: env.isProduction || ORIGIN.startsWith('https://'),
    fileSecret: (process.env.FILE_LINK_SECRET ?? '').trim() || env.sessionSecret,
    brand: { name: BRAND.name, origin: ORIGIN, accent: BRAND.blue, accentText: '#ffffff', logoUrl: `${ORIGIN}/logo-white.svg`, footer: 'AdRunners, door hanger printing and distribution in the Greater Toronto Area. A brand of Almash Corp, Toronto, Ontario.', contactEmail: `investors@${SITE_DOMAIN}` },
    call: <T,>(name: string, p: Record<string, unknown>) => rpc<T>('investor', { p_name: name, p })
  };
  return deps;
}
export async function requireInvestorAdmin(): Promise<string> { return (await requireLearnAdmin('/staff/investors')).id; }
export const currentInvestor = cache(async (): Promise<{ me: InvestorMe; cookie: string } | null> => {
  const cookie = (await cookies()).get(investorCookie(investorDeps()))?.value ?? null;
  const me = await investorMe(investorDeps(), cookie);
  return me && cookie ? { me, cookie } : null;
});
export async function requireInvestor(): Promise<{ me: InvestorMe; cookie: string }> {
  const s = await currentInvestor();
  if (!s) redirect('/investor/sign-in');
  return s;
}
export const readLibrary = (cookie: string): Promise<Library> => investorLibrary(investorDeps(), cookie);
export const markNoticesRead = (cookie: string): Promise<void> => investorNoticesRead(investorDeps(), cookie);
export const investorFeedItems = (): FeedItem[] => investorFeed(updates as DeckUpdate[], { brands: SISTERS });
