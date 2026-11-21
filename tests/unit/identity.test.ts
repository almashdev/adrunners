import { describe, expect, it } from 'vitest';
import { clientIp, foldIdentity, signupEmailProblem } from '@/lib/identity';

const h = (v: string | null) => ({ get: (k: string) => (k === 'cf-connecting-ip' ? v : null) });
describe('identity (security checklist 11 and 20)', () => {
  it('full-width and mixed-case letters fold to one address', () => { expect(foldIdentity('ＡＤＡ@Example.test ')).toBe('ada@example.test'); });
  it('a look-alike letter from another script cannot register', () => { expect(signupEmailProblem(foldIdentity('аda@example.test'))).not.toBeNull(); expect(signupEmailProblem('ada@example.test')).toBeNull(); });
  it('only CF-Connecting-IP is read, and only when it is an address', () => {
    expect(clientIp(h('203.0.113.7'))).toBe('203.0.113.7');
    expect(clientIp(h('2001:db8::1'))).toBe('2001:db8::1');
    expect(clientIp(h('not an ip'))).toBe('unknown');
    expect(clientIp({ get: (k: string) => (k === 'x-forwarded-for' ? '203.0.113.9' : null) })).toBe('unknown');
  });
});
