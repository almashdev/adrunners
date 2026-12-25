import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { ViewDoc } from '@/features/mobile/view';
import { FAQ } from '@/lib/faq';
import type { SiteData } from '@/lib/site-types';
import { FOOTER_LINKS, HERO_STATS, HOW_STEPS, OFFERS } from '@/features/site/home-copy';
import { buildPage, isNotFound, notFoundPage } from '@/server/mobile/pages/registry';
import '@/server/mobile/pages/site';
import { rich, steps } from '@/features/mobile/view';
import { aboutPage, bundlesPage, cancellationPage, careersPage, contactPage, deliverPage, faqPage, guidePage, homePage, howPage, menuPage, partnersPage, pricingPage, privacyPage, termsPage } from '@/server/mobile/pages/site';
import { siteModule } from '@/server/mobile/site';
import type { MobileCtx } from '@/server/mobile/ctx';
import { guideBlocks } from '@/server/mobile/pages/guide-html';

const site: SiteData = {
  settings: { phone: '(555) 010-0142', support_email: 'help@example.test', estimate_note: 'Estimates are not final.', referral_flat_cents: 2500, referral_cookie_days: 60,
    bundle_tiers: [[3, 500], [6, 1000]] as never, late_booking_tiers: [[7, 1500]] as never, late_booking_on: true, discount_cap_bp: 3000, bundle_discount_pct: 10 },
  areas: [{ slug: 'north-test', name: 'North Test', icon: '🏘️', headline: '', intro: '', meta_title: '', meta_description: '', dist_mult: 1.2, households: 1000, updated_at: '', runs: [], near: [], map: null }],
  slot_types: [], industries: [],
  rates: [{ kind: 'print_base', key: '4x9', value: 0.08 }, { kind: 'print_base', key: '5x8', value: 0.09 }, { kind: 'sides_mult', key: 'Double Sided', value: 1.2 }, { kind: 'color_mult', key: 'Full Colour', value: 1 },
    { kind: 'qty_break', key: '5000', value: 0.9 }, { kind: 'freq_mult', key: 'One-Time', value: 1 }],
};
const all = (d: ViewDoc) => JSON.stringify(d);
const KINDS = ['h1', 'h2', 'h3', 'p', 'quiet', 'note', 'badges', 'kv', 'list', 'image', 'button', 'form', 'card', 'chips', 'steps', 'stats', 'faq', 'code', 'table', 'bars', 'divider', 'rich', 'section', 'panel', 'bullets', 'custom', 'qr', 'map', 'hero', 'showcase', 'marquee', 'places', 'timeline', 'footer'];

describe('page builders', () => {
  const docs: Array<[string, ViewDoc, string]> = [
    ['about', aboutPage(site), 'about'], ['how-it-works', howPage(site), 'how-it-works'], ['pricing', pricingPage(site), 'pricing'], ['bundles', bundlesPage(site), 'bundles'],
    ['partners', partnersPage(site), 'partners'], ['faq', faqPage(site), 'faq'], ['contact', contactPage(site), 'contact'], ['privacy', privacyPage(site), 'privacy'],
    ['terms', termsPage(site), 'terms'], ['cancellation', cancellationPage(site), 'cancellation'],
    ['careers', careersPage([{ id: 'r1', title: 'Route Lead', location: 'Toronto', type: 'Part time', summary: 'Lead a crew.', applyUrl: 'https://almash.ca/careers/r1' }], site, 'https://almash.ca/careers'), 'careers'],
    ['deliver', deliverPage([{ id: 'r1', title: 'Route Lead', location: 'Toronto', type: 'Part time', summary: 'Lead a crew.', applyUrl: 'https://almash.ca/careers/r1' }], site, 'https://almash.ca/careers'), 'deliver'],
    ['guide', guidePage({ title: 'Guide', blurb: 'Learn.', sections: [{ slug: 'a', title: 'Start', blurb: '', html: '<section class="gd-task"><h2 class="gd-h2">Book</h2><p class="gd-p">Do <b class="gd-ui">this</b> &amp; that.</p></section>' }] }, site), 'guide'],
  ];
  it.each(docs)('%s uses kit blocks, no dashes, has a hero, a path and ends with the footer', (_n, d, route) => {
    for (const b of d.blocks) expect(KINDS).toContain(b.t);
    expect(all(d)).not.toMatch(/[\u2013\u2014]/);
    expect(d.blocks.find((b) => b.t === 'hero')).toBeTruthy();
    expect(d.path).toBe(`/${route}`);
    expect(d.blocks.at(-2)?.t).toBe('footer');
    expect(d.blocks.at(-1)).toEqual({ t: 'custom', key: 'pause' });
  });
  it('home carries every section of the website home page and the site data', () => {
    const d = homePage(site), j = all(d);
    for (const k of ['showcase', 'marquee', 'section', 'card', 'custom', 'footer']) expect(d.blocks.some((b) => b.t === k)).toBe(true);
    for (const s of HERO_STATS) expect(j).toContain(s.display);
    for (const s of HOW_STEPS) expect(j).toContain(s.title);
    expect(j).toContain('North Test'); expect(j).toContain('/areas/north-test'); expect(j).toContain('tel:5550100142'.replace('5550100142', '(555)010-0142'.replace(/[^\d+]/g, '')));
    expect(d.blocks.filter((b) => b.t === 'custom').map((b) => (b as { key: string }).key)).toEqual(['street', 'brandPanel', 'calculator', 'brandPanel', 'contact', 'brandPanel', 'pause']);
    expect(j).toContain('help@example.test');
  });
  it('home sections carry the ids the site links to, and the hero button scrolls to the first', () => {
    const d = homePage(site), ids = d.blocks.flatMap((b) => (b.id ? [b.id] : []));
    expect(ids).toEqual(['areas', 'how-it-works', 'why-adrunners', 'sizes', 'calculator', 'compare', 'web-support', 'questions', 'contact']);
    expect(d.blocks.filter((b) => b.t === 'section').every((b) => (b as { accent?: boolean }).accent === true)).toBe(true);
    expect((d.blocks[0] as { ctas: Array<{ to: string }> }).ctas.map((c) => c.to)).toEqual(['/request', '#how-it-works']);
    expect(all(d)).toContain('"to":"#calculator"');
    for (const l of all(d).match(/"to":"#[a-z-]+"/g) ?? []) expect(ids).toContain(l.slice(7, -1));
  });
  it('an icon key of the website never reaches the app as text, and the quick start carries dates and prices', () => {
    const d = homePage(site);
    expect(all(d)).not.toMatch(/"icon":"[a-z]/); expect(all(howPage(site))).not.toMatch(/"icon":"[a-z]/);
    const q = (d.blocks.find((b) => b.t === 'custom' && (b as { key: string }).key === 'street') as unknown as { props: { quick: { areas: Array<{ slug: string; price: number; runs: unknown[] }>; qty: number } } }).props.quick;
    expect(q.areas[0]).toMatchObject({ slug: 'north-test', runs: [] }); expect(q.areas[0]!.price).toBeGreaterThan(0); expect(q.qty).toBe(2500);
  });
  it('another page keeps "/#id" so the app opens the home page and scrolls to the section', () => {
    expect(all(pricingPage(site))).toContain('"to":"/#calculator"');
    expect(all(howPage(site))).toContain('"to":"/#calculator"');
  });
  it('home hero is the dark showcase with the wordmark, the marquee is the accent strip, the footer has rows and the phone', () => {
    const d = homePage(site);
    expect(d.blocks[0]).toMatchObject({ t: 'showcase', dark: true, logo: 'AdRunners' });
    expect(d.blocks.find((b) => b.t === 'marquee')).toMatchObject({ speed: 'normal', tone: 'accent' });
    const f = d.blocks.find((b) => b.t === 'footer') as { links: Array<{ to: string }>; rows: Array<Array<{ to: string }>>; phone: string };
    expect(f.phone).toBe('(555) 010-0142');
    expect(d.blocks.some((b) => b.id === 'web-support')).toBe(true);
    expect([...f.links, ...f.rows.flat()].map((l) => l.to)).toEqual(FOOTER_LINKS.map((l) => l.href));
    expect(f.rows.flat().map((l) => l.to)).toContain('/#areas');
  });
  it('quiet text is quiet, and a step with no body has no empty line', () => {
    expect(rich(['a'])).toMatchObject({ t: 'rich', quiet: true });
    expect(rich(['a'], false)).not.toHaveProperty('quiet');
    expect(steps(['One'])).toEqual({ t: 'steps', items: [{ title: 'One' }] });
  });
  it('the home page source imports every section the builder draws', () => {
    const s = readFileSync('src/app/(site)/page.tsx', 'utf8');
    for (const c of ['Hero', 'ValueStrip', 'HowItWorks', 'WhyAdRunners', 'Areas', 'Sizes', 'Calculator', 'CompareWays', 'WebSupport', 'HomeFaq', 'ContactForm', 'FinalCTA', 'Footer']) expect(s).toContain(`<${c} />`);
  });
  it('faq is the site list; bundles follow the settings; pricing reads the rate card', () => {
    expect((faqPage(site).blocks.find((b) => b.t === 'faq') as { items: unknown[] }).items).toHaveLength(FAQ.length);
    expect(all(bundlesPage(site))).toContain('3 or more'); expect(all(bundlesPage(site))).toContain('5 percent');
    expect(all(pricingPage(site))).toContain('$0.09'); expect(all(pricingPage(site))).toContain('North Test');
  });
  it('legal pages are the site text with the support email', () => {
    expect(all(privacyPage(site))).toContain('help@example.test');
    expect(all(termsPage(site))).toContain('Estimates are not final.');
    expect(all(cancellationPage(site))).toContain('"/terms"');
  });
  it('careers with no roles links to the central page', () => {
    expect(all(careersPage([], site, 'https://almash.ca/careers'))).toContain('No AdRunners roles are open right now.');
    expect(all(careersPage(null, site, 'https://almash.ca/careers'))).toContain('could not be loaded');
  });
  it('menu has the website tree, and the signed-in variant', () => {
    const out = all(menuPage(false)), inn = all(menuPage(true));
    for (const h of ['/advertise', '/distribution', '/pricing', '/how-it-works', '/areas', '/guide', '/about', '/contact', '/sign-in']) expect(out).toContain(`"${h}"`);
    expect(out).not.toContain('"/account"'); expect(inn).toContain('"/account"'); expect(inn).not.toContain('"/sign-in"');
    for (const l of OFFERS) expect(out).toContain(`"${l.href}"`);
    for (const l of FOOTER_LINKS.filter((l) => !l.href.includes('#') && !['/sign-in', '/request'].includes(l.href))) expect(out).toContain(`"${l.href}"`);
  });
  it('breadcrumbs open the earlier pages', () => {
    expect(bundlesPage(site).blocks[0]).toEqual({ t: 'rich', parts: [{ text: 'Home', to: '/' }, { text: ' / ' }, { text: 'Pricing', to: '/pricing' }, { text: ' / ' }, { text: 'Bundles' }] });
  });
  it('404 page offers a way home', () => { expect(all(notFoundPage('/nope'))).toContain('"/"'); });
});

describe('registry', () => {
  it('finds the most specific route and answers the 404 page for an unknown path', async () => {
    expect((await buildPage('/nothing-here', '')).blocks[0]).toMatchObject({ t: 'hero', eyebrow: '404' });
    expect((await buildPage('/a%E0%A4%A', '')).blocks[0]).toMatchObject({ t: 'hero', eyebrow: '404' });
    expect((await buildPage('/__menu', '', true)).path).toBe('/__menu?in=1');
  });
});

describe('the 404 answer', () => {
  const run = async (rest: string) => {
    const sent: Array<{ ok: boolean; status?: number; code?: string; doc?: ViewDoc; data?: ViewDoc }> = [];
    const ctx = { ctx: 0, params: { rest }, url: new URL('https://x.test/api/m/v1/v/' + rest), origin: 'https://x.test',
      route: { method: 'GET', path: '/v/*' }, ok: (data: ViewDoc) => { sent.push({ ok: true, data }); return new Response(); },
      fail: (_e: string, code: string, status: number, doc?: ViewDoc) => { sent.push({ ok: false, code, status, doc }); return new Response(); } } as unknown as MobileCtx;
    await siteModule(ctx);
    return sent[0]!;
  };
  it('an unknown path answers not_found with status 404 and the 404 page as doc', async () => {
    const r = await run('nothing-here');
    expect(r).toMatchObject({ ok: false, code: 'not_found', status: 404 });
    expect(r.doc!.blocks[0]).toMatchObject({ t: 'hero', eyebrow: '404' });
    expect(all(r.doc!)).toContain('"to":"/"');
  });
  it('a page the registry knows is not a 404', () => {
    expect(isNotFound(notFoundPage('/x'))).toBe(true);
    expect(isNotFound(aboutPage(site))).toBe(false);
  });
});

describe('guide html', () => {
  it('reads the kit guide markup', () => {
    const b = guideBlocks('<h2 class="gd-h2">T</h2><ol class="gd-ol"><li><span class="gd-n">1</span><div class="gd-t">Open <b class="gd-ui">Menu</b></div></li></ol><aside class="gd-box gd-box--warn"><span class="gd-lbl">Watch out</span><div>Careful</div></aside><ul class="gd-ul"><li>a &lt; b</li></ul>');
    expect(b).toEqual([{ t: 'h2', text: 'T' }, { t: 'steps', items: [{ title: 'Open Menu' }] }, { t: 'note', tone: 'warn', text: 'Watch out: Careful' }, { t: 'bullets', style: 'bullets', items: ['a < b'] }]);
  });
});
