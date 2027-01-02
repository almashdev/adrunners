import { describe, expect, it } from 'vitest';
import { checkRedirects } from '@almash/kit/src/seo/removed-pages.ts';
import { loadWorldPlaces } from '@almash/kit/world-places';
import { resolve } from '@/lib/seo-grid/engine';
import { ADRUNNERS } from '@/lib/seo-grid/defs';
import { dir, placeIndex } from '@/lib/seo-grid/places';
import { retiredTarget } from '@/lib/seo-grid/retired';

// REQ-026 / platform REQ-101: a cut address answers one permanent redirect to the closest address that really resolves.
const live = (p: string) => resolve(ADRUNNERS, p) !== null;
const rows = loadWorldPlaces(dir()).all();

describe('removed pages', () => {
  // the first look-up reads every place of the world: 2 s alone, more when the whole suite runs beside it
  it('the layout level of a campaign goes to the campaign page', { timeout: 30000 }, () => {
    expect(live('/campaign/restaurants/door-hangers/print-only/part-campaign/half-page-one-side')).toBe(false);
    expect(retiredTarget('/campaign/restaurants/door-hangers/print-only/part-campaign/half-page-one-side', live)).toBe('/campaign/restaurants/door-hangers/print-only/part-campaign');
    expect(retiredTarget('/campaign/restaurants/door-hangers/print-only/part-campaign/half-page-one-side/in/canada-ontario-toronto', live)).toBe('/campaign/restaurants/door-hangers/print-only/part-campaign/in/canada-ontario-toronto');
  });
  it('a foreign town goes to Canada and a Canadian neighbourhood with no data goes to a served place', () => {
    expect(retiredTarget('/campaign/restaurants/door-hangers/print-only/in/france-new-aquitaine-blaye', live)).toBe('/campaign/restaurants/door-hangers/print-only/in/canada');
    const hood = rows.find((r) => r.country === 'CA' && r.feature === 'neighbourhood' && !placeIndex().bySlug.has(r.slug))!;
    const to = retiredTarget(`/in/${hood.slug}`, live)!;
    expect(live(to)).toBe(true);
  });
  it('live and unknown addresses are not redirected, and no redirect is a chain', () => {
    expect(retiredTarget('/campaign/restaurants/door-hangers/print-only', live)).toBeNull();
    expect(retiredTarget('/in/canada-ontario-toronto', live)).toBeNull();
    expect(retiredTarget('/nonsense/page', live)).toBeNull();
    expect(retiredTarget('/campaign/restaurants/door-jamb/print-only/part-campaign', live)).toBe('/campaign/restaurants/door-hangers/print-only/part-campaign');
    expect(retiredTarget('/campaign/restaurants/direct-mail/in/canada-ontario-toronto', live)).toBe('/campaign/restaurants/flyers/in/canada-ontario-toronto');
    const map: Record<string, string> = {};
    for (const r of rows.filter((x) => !placeIndex().bySlug.has(x.slug)).slice(0, 400)) { const p = `/in/${r.slug}`; const to = retiredTarget(p, live); if (to) map[p] = to; }
    expect(Object.keys(map).length).toBeGreaterThan(300);
    expect(checkRedirects(map, live)).toEqual([]);
  });
});
