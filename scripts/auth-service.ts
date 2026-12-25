// A small stand-in for the business's own auth service (the GoTrue calls src/integrations/auth/gotrue.ts makes), people in memory.
// The live-mode browser run needs it: the fake auth adapter does not exist on a live server (scripts/stack.ts, E2E_LIVE=1).
import { randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

interface Person { id: string; email: string; password: string; email_confirmed_at: string | null; user_metadata: { name?: string } }
export async function startAuthService(serviceKey: string): Promise<{ url: string; close(): void }> {
  const people = new Map<string, Person>(), links = new Map<string, { email: string; type: string }>(), access = new Map<string, string>();
  const user = (p: Person) => ({ id: p.id, email: p.email, email_confirmed_at: p.email_confirmed_at, user_metadata: p.user_metadata });
  const session = (p: Person) => { const t = randomUUID(); access.set(t, p.email); return { access_token: t, user: user(p) }; };
  const server: Server = createServer(async (req, res) => {
    let raw = ''; for await (const c of req) raw += c;
    const b = JSON.parse(raw || '{}') as { type?: string; email?: string; password?: string; token_hash?: string; data?: { name?: string } };
    const say = (status: number, body: unknown) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
    const bearer = (req.headers.authorization ?? '').replace('Bearer ', ''), path = (req.url ?? '').split('?')[0]!;
    if (req.headers.apikey !== serviceKey) return say(401, { error_code: 'no_authorization' });
    if (path === '/admin/generate_link' && bearer === serviceKey) {
      let p = people.get(b.email!);
      if (b.type === 'signup') {
        if (p?.email_confirmed_at) return say(422, { error_code: 'email_exists' });
        if (!p) { p = { id: randomUUID(), email: b.email!, password: b.password!, email_confirmed_at: null, user_metadata: b.data ?? {} }; people.set(p.email, p); }
      } else if (!p) return say(404, { error_code: 'user_not_found' });
      const hashed_token = randomUUID().replace(/-/g, ''); links.set(hashed_token, { email: b.email!, type: b.type! });
      return say(200, { hashed_token, verification_type: b.type, user: user(p!) });
    }
    if (path.startsWith('/admin/users/') && bearer === serviceKey) { for (const [e, p] of people) if (path.endsWith(p.id)) people.delete(e); return say(200, {}); }
    if (path === '/verify') {
      const l = links.get(b.token_hash!); links.delete(b.token_hash!);
      const p = l && l.type === b.type ? people.get(l.email) : undefined;
      if (!p) return say(403, { error_code: 'otp_expired' });
      p.email_confirmed_at ??= new Date().toISOString();
      return say(200, session(p));
    }
    if (path === '/token') { const p = people.get(b.email ?? ''); return p?.email_confirmed_at && p.password === b.password ? say(200, session(p)) : say(400, { error_code: 'invalid_credentials' }); }
    if (path === '/user') { const p = people.get(access.get(bearer) ?? ''); if (!p) return say(401, {}); p.password = b.password!; return say(200, user(p)); }
    return say(404, {});
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, close: () => server.close() };
}
