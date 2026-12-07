import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BLOCK_KINDS, type PageDoc } from '@/features/mobile/blocks';
import { FAQ } from '@/lib/faq';
import type { SiteData } from '@/lib/site-types';
import { FOOTER_LINKS, HERO_STATS, HOW_STEPS } from '@/features/site/home-copy';
import { buildPage, matchPattern, registerPage } from '@/server/mobile/pages/registry';
import '@/server/mobile/pages/site';
import { aboutPage, bundlesPage, cancellationPage, careersPage, contactPage, faqPage, guidePage, homePage, howPage, menuPage, notFoundPage, partnersPage, pricingPage, privacyPage, termsPage } from '@/server/mobile/pages/site';
import { guideBlocks } from '@/server/mobile/pages/guide-html';

const site: SiteData = {
  settings: { phone: '(555) 010-0142', support_email: 'help@example.test', estimate_note: 'Estimates are not final.', referral_flat_cents: 2500, referral_cookie_days: 60,
    bundle_tiers: [[3, 500], [6, 1000]] as never, late_booking_tiers: [[7, 1500]] as never, late_booking_on: true, discount_cap_bp: 3000, bundle_discount_pct: 10 },
  areas: [{ slug: 'north-test', name: 'North Test', icon: '🏘️', headline: '', intro: '', meta_title: '', meta_description: '', dist_mult: 1.2, households: 1000, updated_at: '', runs: [], map: null }],
  slot_types: [], industries: [],
  rates: [{ kind: 'print_base', key: '4x9', value: 0.08 }, { kind: 'print_base', key: '5x8', value: 0.09 }, { kind: 'sides_mult', key: 'Double Sided', value: 1.2 }, { kind: 'color_mult', key: 'Full Colour', value: 1 },
    { kind: 'qty_break', key: '5000', value: 0.9 }, { kind: 'freq_mult', key: 'One-Time', value: 1 }],
};
const all = (d: PageDoc) => JSON.stringify(d);
const src = (route: string) => readFileSync(`src/app/(site)/${route}/page.tsx`, 'utf8').replace(/&apos;/g, "'");

describe('page builders', () => {
  const docs: Array<[string, PageDoc, string]> = [
    ['about', aboutPage(site), 'about'], ['how-it-works', howPage(site), 'how-it-works'], ['pricing', pricingPage(site), 'pricing'], ['bundles', bundlesPage(site), 'bundles'],
    ['partners', partnersPage(site), 'partners'], ['faq', faqPage(site), 'faq'], ['contact', contactPage(site), 'contact'], ['privacy', privacyPage(site), 'privacy'],
    ['terms', termsPage(site), 'terms'], ['cancellation', cancellationPage(site), 'cancellation'],
    ['careers', careersPage([{ id: 'r1', title: 'Route Lead', location: 'Toronto', type: 'Part time', summary: 'Lead a crew.', applyUrl: 'https://almash.ca/careers/r1' }], site, 'https://almash.ca/careers'), 'careers'],
    ['guide', guidePage({ title: 'Guide', blurb: 'Learn.', sections: [{ slug: 'a', title: 'Start', blurb: '', html: '<section class="gd-task"><h2 class="gd-h2">Book</h2><p class="gd-p">Do <b class="gd-ui">this</b> &amp; that.</p></section>' }] }, site), 'guide'],
  ];
  it.each(docs)('%s uses known blocks, no dashes, ends with the footer', (_n, d) => {
    for (const b of d.blocks) expect(BLOCK_KINDS).toContain(b.kind);
    expect(all(d)).not.toMatch(/[\u2013\u2014]/);
    expect(d.blocks.at(-1)?.kind).toBe('footer');
    expect(d.title.length).toBeGreaterThan(2);
  });
  it.each(docs)('%s: title and description match the web page metadata', (_n, d, route) => {
    const s = src(route);
    expect(s).toContain(`title: '${d.title}'`);
    if (d.description) expect(s).toContain(d.description);
  });
  it('home carries every section of the website home page and the site data', () => {
    const d = homePage(site), j = all(d);
    for (const k of ['showcase', 'marquee', 'section', 'cards', 'panel', 'form', 'footer']) expect(d.blocks.some((b) => b.kind === k)).toBe(true);
    for (const s of HERO_STATS) expect(j).toContain(s.display);
    for (const s of HOW_STEPS) expect(j).toContain(s.title);
    expect(j).toContain('North Test'); expect(j).toContain('/areas/north-test'); expect(j).toContain('tel:5550100142'.replace('5550100142', '(555)010-0142'.replace(/[^\d+]/g, '')));
    expect(d.blocks.filter((b) => b.kind === 'form').map((b) => (b as { name: string }).name)).toEqual(['calculator', 'contact']);
    expect(j).toContain('help@example.test');
  });
  it('the home page source imports every section the builder draws', () => {
    const s = readFileSync('src/app/(site)/page.tsx', 'utf8');
    for (const c of ['Hero', 'ValueStrip', 'HowItWorks', 'WhyAdRunners', 'Areas', 'Calculator', 'WebSupport', 'ContactForm', 'FinalCTA', 'Footer']) expect(s).toContain(`<${c} />`);
  });
  it('faq is the site list; bundles follow the settings; pricing reads the rate card', () => {
    expect((faqPage(site).blocks.find((b) => b.kind === 'faq') as { items: unknown[] }).items).toHaveLength(FAQ.length);
    expect(all(bundlesPage(site))).toContain('3 or more'); expect(all(bundlesPage(site))).toContain('5 percent');
    expect(all(pricingPage(site))).toContain('$0.09'); expect(all(pricingPage(site))).toContain('North Test');
  });
  it('legal pages are the site text with the support email', () => {
    expect(all(privacyPage(site))).toContain('help@example.test');
    expect(all(termsPage(site))).toContain('Estimates are not final.');
    expect(all(cancellationPage(site))).toContain('/terms#cancellations');
  });
  it('careers with no roles links to the central page', () => {
    expect(all(careersPage([], site, 'https://almash.ca/careers'))).toContain('No AdRunners roles are open right now.');
    expect(all(careersPage(null, site, 'https://almash.ca/careers'))).toContain('could not be loaded');
  });
  it('menu has the website tree, and the signed-in variant', () => {
    const out = all(menuPage(false)), inn = all(menuPage(true));
    for (const h of ['/advertise', '/distribution', '/pricing', '/how-it-works', '/areas', '/guide', '/about', '/contact', '/sign-in']) expect(out).toContain(`"${h}"`);
    expect(out).not.toContain('"/account"'); expect(inn).toContain('"/account"'); expect(inn).not.toContain('"/sign-in"');
    for (const l of FOOTER_LINKS.filter((l) => !l.href.includes('#') && !['/sign-in', '/request'].includes(l.href))) expect(out).toContain(`"${l.href}"`);
  });
  it('404 page offers a way home', () => { expect(all(notFoundPage('/nope'))).toContain('"/"'); });
});

describe('registry', () => {
  it('matches patterns, most specific first', async () => {
    expect(matchPattern('/a/[x]', '/a/b')).toEqual({ x: 'b' });
    expect(matchPattern('/a/[...r]', '/a/b/c')).toEqual({ r: 'b/c' });
    expect(matchPattern('/a', '/b')).toBeNull();
    registerPage('/zz/[x]', () => ({ path: '/zz/1', title: 'one', blocks: [] }));
    registerPage('/zz/[...r]', () => ({ path: '/zz/1', title: 'rest', blocks: [] }));
    expect((await buildPage('/zz/1', ''))?.title).toBe('one');
    expect(await buildPage('/nothing-here', '')).toBeNull();
  });
});

describe('guide html', () => {
  it('reads the kit guide markup', () => {
    const b = guideBlocks('<h2 class="gd-h2">T</h2><ol class="gd-ol"><li><span class="gd-n">1</span><div class="gd-t">Open <b class="gd-ui">Menu</b></div></li></ol><aside class="gd-box gd-box--warn"><span class="gd-lbl">Watch out</span><div>Careful</div></aside><ul class="gd-ul"><li>a &lt; b</li></ul>');
    expect(b).toEqual([{ kind: 'heading', level: 2, text: 'T' }, { kind: 'list', style: 'steps', items: ['Open Menu'] }, { kind: 'notice', tone: 'warn', text: 'Watch out: Careful' }, { kind: 'list', style: 'bullets', items: ['a < b'] }]);
  });
});
