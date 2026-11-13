import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FAQ } from '@/lib/faq';
import { SCHEMA_MARKER } from '@/lib/schema-marker';
import { SITE_DESCRIPTION, SITE_TITLE } from '@/lib/seo';
import { cleanRoles } from '@/server/careers';
import { checkMeta } from '@almash/kit/seo';

describe('schema marker', () => {
  it('equals the highest migration number', () => {
    const files = fs.readdirSync('db/migrations').filter((f) => /^\d{4}_[a-z0-9_]+\.sql$/.test(f)).sort();
    expect(SCHEMA_MARKER).toBe(files.at(-1)!.slice(0, 4));
    expect(fs.readFileSync(`db/migrations/${files.at(-1)}`, 'utf8')).toContain(`set version = ${Number(SCHEMA_MARKER)},`);
  });
  it('every migration is numbered once, in order, and ends by setting its own number', () => {
    const files = fs.readdirSync('db/migrations').sort();
    files.forEach((f, i) => {
      expect(f).toMatch(/^\d{4}_[a-z0-9_]+\.sql$/);
      expect(Number(f.slice(0, 4))).toBe(i + 1);
      if (i > 0) expect(fs.readFileSync(`db/migrations/${f}`, 'utf8').trim().endsWith(`update app.schema_marker set version = ${i + 1}, applied_at = now();`), f).toBe(true);
    });
  });
});

describe('careers feed', () => {
  it('keeps plain text roles of this business, keeps apply links on almash.ca, and never reads pay', () => {
    const roles = cleanRoles({ roles: [
      { id: 'r1', title: 'Distributor <b>lead</b>', business: 'adrunners', salary: '1', pay: '2', summary: '<script>x</script>Walk routes', apply_url: 'https://almash.ca/careers/apply?role=r1' },
      { id: 'r4', title: 'Evil link', business: 'adrunners', apply_url: 'https://evil.example.test/phish' }, { id: 'r5', title: 'Script link', business: 'adrunners', apply_url: 'javascript:alert(1)' },
      { id: 'r2', title: 'Other', business: 'another' }, { id: '../x', title: 'Bad id', business: 'adrunners' }, { id: 'r3', business: 'adrunners' }, 'junk'] });
    expect(roles).toEqual([
      { id: 'r1', title: 'Distributor lead', location: null, type: null, summary: 'xWalk routes', applyUrl: 'https://almash.ca/careers/apply?role=r1' },
      { id: 'r4', title: 'Evil link', location: null, type: null, summary: null, applyUrl: 'https://almash.ca/careers' },
      { id: 'r5', title: 'Script link', location: null, type: null, summary: null, applyUrl: 'https://almash.ca/careers' }]);
    expect(JSON.stringify(roles)).not.toMatch(/salary|pay/);
    expect(cleanRoles(null)).toEqual([]);
  });
});

describe('copy', () => {
  it('the home title and description fit the search result lengths', () => { expect(checkMeta({ title: SITE_TITLE, description: SITE_DESCRIPTION })).toEqual([]); });
  it('FAQ answers are plain and free of long dashes', () => { for (const f of FAQ) { expect(f.answer).not.toMatch(/[\u2013\u2014]/); expect(f.answer.length).toBeGreaterThan(40); } });
});
