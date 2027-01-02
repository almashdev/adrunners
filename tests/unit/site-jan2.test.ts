import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { chatLines } from '@/features/chat/chat-lines';
import { mailDesks } from '@/lib/mail-desks';
import { addressHelp, postalPlace, suggestPlaces } from '@/lib/address/lookup';

describe('address help (REQ-150)', () => {
  it('names the town of a postal code, and the province alone where one code has many villages', () => {
    expect(postalPlace('l5b 3c1')).toEqual({ city: 'Mississauga', province: 'Ontario', label: 'Mississauga, Ontario' });
    expect(postalPlace('M5V')?.label).toBe('Toronto, Ontario');
    expect(postalPlace('V6B')?.label).toBe('Vancouver, British Columbia');
    expect(postalPlace('L0A')?.label).toBe('Ontario');
    expect(postalPlace('X0A')?.label).toBe('Nunavut');
    for (const bad of ['', 'L5', '90210', 'D5B', 'Z1A', 'hello']) expect(postalPlace(bad), bad).toBeNull();
  });
  it('suggests towns while typing, Ontario first, and neighbourhoods only where asked', () => {
    expect(suggestPlaces('missi')[0]).toEqual({ name: 'Mississauga', label: 'Mississauga, Ontario' });
    expect(suggestPlaces('st. cath')[0]?.name).toMatch(/Catharines/);
    expect(suggestPlaces('montreal').some((r) => r.name === 'Montréal')).toBe(true);
    expect(suggestPlaces('m')).toEqual([]);
    expect(suggestPlaces('o').length).toBeLessThanOrEqual(6);
    expect(suggestPlaces('L5B')).toEqual([]);
    expect(suggestPlaces('l5b', true)).toEqual([{ name: 'L5B', label: 'L5B, Mississauga, Ontario' }]);
    expect(suggestPlaces('port cred', true)[0]?.label).toBe('Port Credit, Ontario');
    expect(suggestPlaces('port cred')).toEqual([]);
  });
  it('answers what the website and the app ask for', () => {
    expect(addressHelp(new URLSearchParams('postal=K1A'))).toHaveProperty('place');
    expect(addressHelp(new URLSearchParams('postal=zzz'))).toEqual({ place: null });
    expect(addressHelp(new URLSearchParams(''))).toEqual({ rows: [] });
  });
});

describe('mail to the business', () => {
  it('the address the site asks people to write to is one of our desks, whatever the e-Transfer address is', () => {
    expect(mailDesks('pay@example.test', ' Sales@Example.test ')).toEqual(expect.arrayContaining(['pay@example.test', 'sales@example.test']));
    expect(readFileSync('src/app/api/webhooks/mail/route.ts', 'utf8')).toContain("mailDesks(pay, setting(site, 'support_email'))");
  });
});

describe('the chat on public pages (REQ-145)', () => {
  it('every public page family is silent on purpose or has a line of its own', () => {
    const general = chatLines('/some-page-nobody-has')!;
    const families = readdirSync('src/app/(site)', { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => `/${d.name}`);
    expect(families.length).toBeGreaterThan(30);
    for (const path of ['/', ...families]) { const own = chatLines(path); if (own) expect(general, `${path} has no line of its own in chat-lines.ts`).not.toContain(own[0]); }
  });
});
