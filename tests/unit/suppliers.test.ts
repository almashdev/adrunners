import { describe, expect, it } from 'vitest';
import type { Track } from '@almash/kit/steps';
import { buildEmail } from '@/emails/catalogue';
import { moneyTiles } from '@/features/routes/model';
import { routesView } from '@/features/mobile/partner-views';
import { mailVars } from '@/server/mail';
import { vi } from 'vitest';

vi.mock('server-only', () => ({}));
const page = { name: 'Sam Test', today: '2026-12-24', rate_per_1000_cents: 7000, photos_min: 5, photos_doors_each: 100, photos_max: 200, photo_max_mb: 8, routes: [] };

describe('the page of a distributor (0150)', () => {
  it('opens with the money, in the words of the statement', () => {
    expect(moneyTiles({ waiting_cents: 7000, owed_cents: 123456, paid_cents: 0 })).toEqual([{ label: 'Being checked', value: '$70.00' }, { label: 'Confirmed, to be paid', value: '$1,234.56' }, { label: 'Paid to you', value: '$0.00' }]);
    expect(moneyTiles(undefined)).toEqual([]);
  });
  it('gives the phone the same tiles and the step of now', () => {
    const steps = { stage: 'offer' } as Track, v = routesView({ ...page, money: { waiting_cents: 0, owed_cents: 0, paid_cents: 100 }, steps });
    expect(v.tiles[2]).toEqual({ label: 'Paid to you', value: '$1.00' });
    expect(v.steps?.stage).toBe('offer');
  });
});

it('the reminder says what to do, why and how long, and opens their page', () => {
  const v = mailVars({ code: 'distributor_step', vars: { name: 'Sam Test', path: `/my-routes/${'a'.repeat(64)}`, action: 'Add your bank account', why: 'We pay you there.', time: '3 minutes' } }, 'https://site.example.test');
  const e = buildEmail('distributor_step', v, { origin: 'https://site.example.test' } as Parameters<typeof buildEmail>[2]);
  expect(e.subject).toBe('Your next step: Add your bank account');
  expect(e.text).toContain('Hi Sam'); expect(e.text).toContain('We pay you there.'); expect(e.text).toContain('3 minutes');
  expect(e.html).toContain(`https://site.example.test/my-routes/${'a'.repeat(64)}`);
});
