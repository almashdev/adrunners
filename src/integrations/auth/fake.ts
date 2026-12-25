import { createHash, randomUUID } from 'node:crypto';
import { fail, WORDS, type AuthAdapter, type AuthSession, type LinkKind } from './types';

// The fake auth service: people and one-time tokens in memory. For the local stack and the tests only; index.ts loads
// it by dynamic import and never in production.
interface Person { id: string; email: string; name?: string; hash: string; confirmed: boolean }
const hash = (password: string) => createHash('sha256').update(`fake:${password}`).digest('hex');

export class FakeAuth implements AuthAdapter {
  people = new Map<string, Person>();
  tokens = new Map<string, { email: string; kind: LinkKind }>();
  access = new Map<string, string>();
  private token(email: string, kind: LinkKind) { const t = randomUUID().replace(/-/g, ''); this.tokens.set(t, { email, kind }); return t; }
  private session(p: Person): AuthSession { const accessToken = `fake-${randomUUID()}`; this.access.set(accessToken, p.email); return { accessToken, user: { id: p.id, email: p.email, name: p.name } }; }

  async deleteUser(id: string) {
    for (const [email, p] of this.people) if (p.id === id) this.people.delete(email);
    return true;
  }
  async signUp(email: string, name: string) {
    if (this.people.get(email)?.confirmed) return fail('exists', WORDS.exists);
    // like the real service: a second sign-up for the same address keeps the first one's account
    if (!this.people.has(email)) this.people.set(email, { id: randomUUID(), email, name, hash: '', confirmed: false });
    return { ok: true as const, value: { tokenHash: this.token(email, 'signup') } };
  }
  async magicLink(email: string) {
    if (!this.people.has(email)) this.people.set(email, { id: randomUUID(), email, hash: '', confirmed: false });
    return { ok: true as const, value: { tokenHash: this.token(email, 'magiclink'), kind: 'magiclink' as LinkKind } };
  }
  async recovery(email: string) {
    return { ok: true as const, value: this.people.has(email) ? { tokenHash: this.token(email, 'recovery') } : null };
  }
  async verify(tokenHash: string, kind: LinkKind) {
    const t = this.tokens.get(tokenHash);
    this.tokens.delete(tokenHash);
    const p = t && t.kind === kind ? this.people.get(t.email) : undefined;
    if (!p) return fail('expired', WORDS.expired);
    const first = !p.confirmed;
    if (first) p.hash = '';
    p.confirmed = true;
    return { ok: true as const, value: { ...this.session(p), ...(first ? { firstProof: true as const } : {}) } };
  }
  async password(email: string, password: string) {
    const p = this.people.get(email);
    if (!p || !p.confirmed || !p.hash || p.hash !== hash(password)) return fail('invalid', WORDS.invalid);
    return { ok: true as const, value: this.session(p) };
  }
  async setPassword(accessToken: string, password: string) {
    const p = this.people.get(this.access.get(accessToken) ?? '');
    if (!p) return fail('expired', WORDS.expired);
    if (password.length < 10) return fail('weak', WORDS.weak);
    p.hash = hash(password);
    return { ok: true as const, value: true as const };
  }
  googleUrl() { return null; }
  async exchange() { return fail('expired', WORDS.expired); }
}
