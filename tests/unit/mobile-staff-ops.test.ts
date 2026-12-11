import { describe, expect, it } from 'vitest';
import { matchRoute, MOBILE_ROUTES } from '@/features/mobile/contract';
import { healBody, investorForm, LEDGER_VIEW, readLedgerQuery, STAFF_OPS_ROUTES } from '@/features/mobile/routes-staff-ops';
import { isDay, isView } from '@/features/staff/ledger';

describe('native staff operations API (REQ-094)', () => {
  it('every route needs a staff token, a limit and is in the contract', () => {
    for (const r of STAFF_OPS_ROUTES) {
      expect(r.auth).toBe('staff');
      expect(r.perMinute).toBeGreaterThan(0);
      expect(MOBILE_ROUTES).toContain(r);
    }
    expect(matchRoute('GET', '/staff/ops/dispute/dp_1/kit')?.route.path).toBe('/staff/ops/dispute/:did/kit');
    expect(matchRoute('GET', '/staff/ops/partner/0b0b0b0b-0b0b-0b0b-0b0b-0b0b0b0b0b0b/flyer')?.route.path).toBe('/staff/ops/partner/:id/flyer');
  });
  it('the ledger query takes a known view and valid days only', () => {
    const q = (s: string) => readLedgerQuery(new URLSearchParams(s), isView, isDay);
    expect(q('')).toEqual({ view: 'tb' });
    expect(q('view=gl&from=2026-01-01&to=2026-02-01&account=4000')).toEqual({ view: 'gl', from: '2026-01-01', to: '2026-02-01', account: '4000' });
    expect(q('view=nope')).toBeNull();
    expect(q('view=gl&from=yesterday&account=40')).toEqual({ view: 'gl' });
    expect(LEDGER_VIEW.test('a'.repeat(13))).toBe(false);
  });
  it('an investor action becomes the form the kit reads, and unknown actions are refused', () => {
    const r = investorForm({ what: 'save_investor', name: 'A B', email: 'a@example.test', evil: 'x', note: 'n'.repeat(900) });
    expect(r?.what).toBe('save_investor');
    expect(r?.form.get('email')).toBe('a@example.test');
    expect(r?.form.get('evil')).toBeNull();
    expect((r?.form.get('note') as string).length).toBe(600);
    expect(investorForm({ what: 'archive', item: 'i', archived: true })?.form.get('archived')).toBe('true');
    expect(investorForm({ what: 'drop' })).toBeNull();
    expect(investorForm([])).toBeNull();
  });
  it('a self-healing action maps to the same database call as the site action', () => {
    expect(healBody({ what: 'resolve', incident: 'i', note: 'done' })).toEqual({ fn: 'heal_resolve', done: 'Resolved.', p: { incident: 'i', note: 'done' } });
    expect(healBody({ what: 'save_fix', incident: 'i', action: 'restart' })?.fn).toBe('heal_save_fix');
    expect(healBody({ what: 'toggle', id: 'p', enabled: 'true' })).toEqual({ fn: 'heal_playbook_toggle', done: 'Switched on.', p: { id: 'p', enabled: true } });
    expect(healBody({ what: 'toggle', id: 'p', enabled: false })?.done).toBe('Switched off.');
    expect(healBody({ what: 'x' })).toBeNull();
  });
});
