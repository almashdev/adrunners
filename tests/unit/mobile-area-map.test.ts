import { describe, expect, it } from 'vitest';
import { areaCity, areaMap, areasMap } from '@/server/mobile/pages/area-geo';

describe('live area map (REQ-094)', () => {
  it('puts a delivery area on the map from the shared place set, with neighbours near it', () => {
    const m = areaMap('Mississauga', () => undefined)!;
    expect(m.kind).toBe('map');
    expect(Math.abs(m.center.lat - 43.6)).toBeLessThan(0.5);
    expect(m.markers[0]).toMatchObject({ title: 'Mississauga', main: true });
    expect(m.markers.length).toBeGreaterThan(3);
    expect(m.markers.every((p) => p.lat > 40 && p.lat < 50 && p.lng < -70 && p.lng > -90)).toBe(true);
    expect(m.zoomKm).toBeGreaterThanOrEqual(8);
    expect(m.credit).toMatch(/Place data/);
  });
  it('gives no map for a place the set does not know, and one pin per known area on the overview', () => {
    expect(areaCity('Nowhereville Test')).toBeNull();
    expect(areaMap('Nowhereville Test', () => undefined)).toBeNull();
    const all = areasMap([{ name: 'Mississauga', slug: 'mississauga' }, { name: 'Oakville', slug: 'oakville' }, { name: 'Nowhereville Test', slug: 'x' }])!;
    expect(all.markers.map((p) => p.href)).toEqual(['/areas/mississauga', '/areas/oakville']);
    expect(areasMap([])).toBeNull();
  });
});
