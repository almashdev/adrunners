import { llmsTxt } from '@almash/kit/seo';
import { FAQ } from '@/lib/faq';
import { ORIGIN, SITE_DESCRIPTION } from '@/lib/seo';
import { setting } from '@/lib/site-types';
import { siteData } from '@/server/site';

export const dynamic = 'force-dynamic';
// Plain facts for AI search, built from the same settings and areas as the site, so it always matches.
export async function GET() {
  const site = await siteData();
  return new Response(llmsTxt({
    name: 'AdRunners', url: ORIGIN, summary: SITE_DESCRIPTION, email: setting(site, 'support_email'), phone: setting(site, 'phone') || null,
    serviceArea: site.areas.map((a) => a.name).join(', '),
    sections: [
      { title: 'Main pages', links: [{ name: 'Areas and open slots', path: '/areas' }, { name: 'Pricing', path: '/pricing' }, { name: 'Bundles and multi-month campaigns', path: '/bundles' }, { name: 'How it works', path: '/how-it-works' }, { name: 'Request a slot', path: '/request' }, { name: 'About AdRunners', path: '/about' }, { name: 'FAQ', path: '/faq' }, { name: 'Advertiser guide', path: '/guide' }, { name: 'Contact', path: '/contact' }] },
      { title: 'Areas', links: site.areas.map((a) => ({ name: `Door hanger campaigns in ${a.name}`, path: `/areas/${a.slug}`, note: a.runs[0] ? `next run ${a.runs[0].run_date}, ${a.runs[0].open_slots} slots open` : undefined })) }
    ],
    facts: [['Industry exclusivity', 'One business per industry on each shared run in an area'], ['Reply time', setting(site, 'reply_promise')]],
    faq: FAQ
  }), { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}
