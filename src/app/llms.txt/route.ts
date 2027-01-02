import { llmsTxt } from '@almash/kit/seo';
import { FAQ } from '@/lib/faq';
import { HUBS } from '@/lib/seo-grid/hubs';
import { ORIGIN, SITE_DESCRIPTION } from '@/lib/seo';
import { rateCard } from '@/lib/pricing';
import { shareText } from '@/features/site/pages-copy';
import { setting } from '@/lib/site-types';
import { siteData } from '@/server/site';

export const dynamic = 'force-dynamic';
// Plain facts for AI search, built from the same settings and areas as the site, so it always matches.
export async function GET() {
  const site = await siteData();
  const card = rateCard(site);
  return new Response(llmsTxt({
    name: 'AdRunners', url: ORIGIN, summary: SITE_DESCRIPTION, email: setting(site, 'support_email') || null, phone: setting(site, 'phone') || null,
    serviceArea: site.areas.map((a) => a.name).join(', '),
    sections: [
      { title: 'Main pages', links: [{ name: 'Areas and open slots', path: '/areas' }, { name: 'Pricing', path: '/pricing' }, { name: 'Bundles and multi-month campaigns', path: '/bundles' }, { name: 'How it works', path: '/how-it-works' }, { name: 'Request a slot', path: '/request' }, { name: 'About AdRunners', path: '/about' }, { name: 'FAQ', path: '/faq' }, { name: 'Advertiser guide', path: '/guide' }, { name: 'Referral program', path: '/partners' }, { name: 'Careers', path: '/careers' }, ...(site.settings.gift_cards_on === true ? [{ name: 'Gift cards', path: '/gift-cards' }] : []), ...(site.settings.reviews_shown === true ? [{ name: 'Reviews', path: '/reviews' }] : []), { name: 'Contact', path: '/contact' }] },
      { title: 'Look something up', links: Object.entries(HUBS).map(([root, h]) => ({ name: h.h1, path: `/${root}`, note: h.intro })).concat([{ name: 'Distribution services by area', path: '/distribution', note: 'Door hanger distribution, flyer distribution and print and deliver, by area.' }]) },
      { title: 'Areas', links: site.areas.map((a) => ({ name: `Door hanger and flyer campaigns in ${a.name}`, path: `/areas/${a.slug}`, note: a.runs[0] ? `next run ${a.runs[0].run_date}, ${a.runs[0].open_slots} slots open` : undefined })) }
    ],
    facts: [['How a price is made', `Printing per piece by size, colour, sides, paper and quantity; delivery per door by area. Booking both takes ${shareText(card.bundle_discount)} off`], ['Quantity', `${card.qty_min.toLocaleString('en-CA')} to ${card.qty_max.toLocaleString('en-CA')} pieces`], ['Proof', 'The advertiser approves a proof before anything is printed'], ['Industry exclusivity', 'One business per industry on each shared run in an area'], ['Reply time', setting(site, 'reply_promise')]],
    faq: FAQ
  }), { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}
