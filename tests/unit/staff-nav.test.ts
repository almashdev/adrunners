import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { countText, currentHref, GROUPS, groupsFor, NAV, navFor } from '@/features/staff/nav';

const ROLES = ['admin', 'sales', 'ops', 'finance'];
/** Every staff page with a fixed address (a page of one record is reached from its list). */
const pages = (dir = 'src/app/staff', at = '/staff'): string[] => [
  ...(existsSync(join(dir, 'page.tsx')) ? [at] : []),
  ...readdirSync(dir).filter((f) => !f.startsWith('[') && statSync(join(dir, f)).isDirectory()).flatMap((f) => pages(join(dir, f), `${at}/${f}`))
];

describe('the staff menu', () => {
  it('has at most 7 groups for every role, and none is empty', () => {
    expect(GROUPS.length).toBeLessThanOrEqual(7);
    for (const r of ROLES) { const g = groupsFor(r); expect(g.length, r).toBeLessThanOrEqual(7); expect(g.every((x) => x.items.length > 0), r).toBe(true); }
  });
  it('holds every staff page once, in one group', () => {
    const hrefs = NAV.map((n) => n.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
    expect(pages().filter((p) => !hrefs.includes(p))).toEqual([]);
    expect(hrefs.filter((h) => !existsSync(`src/app${h}/page.tsx`))).toEqual([]);
    expect(NAV.every((n) => GROUPS.some((g) => g.id === n.group))).toBe(true);
  });
  it('groups what the role may open, nothing more or less', () => {
    for (const r of ROLES) expect(groupsFor(r).flatMap((g) => g.items.map((i) => i.href)).sort(), r).toEqual(navFor(r).map((n) => n.href).sort());
    const has = (r: string, h: string) => navFor(r).some((n) => n.href === h);
    expect(['admin', 'finance'].every((r) => has(r, '/staff/bills'))).toBe(true);
    expect(['sales', 'ops'].some((r) => has(r, '/staff/bills'))).toBe(false);
    expect(has('sales', '/staff/print')).toBe(false);
    expect(has('ops', '/staff/print')).toBe(true);
    expect(has('ops', '/staff/settings')).toBe(false);
  });
  it('adds up what waits, and finds the page an address belongs to', () => {
    const sales = groupsFor('admin', { '/staff/bookings': 2, '/staff/leads': 3 }).find((g) => g.id === 'sales')!;
    expect(sales.count).toBe(5);
    expect(countText(120)).toBe('99+');
    const items = navFor('admin');
    expect(currentHref('/staff/print/partners', items)).toBe('/staff/print/partners');
    expect(currentHref('/staff/print/abc', items)).toBe('/staff/print');
    expect(currentHref('/staff', items)).toBe('/staff');
    expect(currentHref('/staff/export', items)).toBeNull();
  });
});
