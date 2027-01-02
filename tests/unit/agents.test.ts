import { beforeEach, describe, expect, it, vi } from 'vitest';
import React, { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { AgentOverview } from '@almash/kit/agents';

const { rpc, sendMail, me } = vi.hoisted(() => ({ rpc: vi.fn(), sendMail: vi.fn(), me: { id: 's1', role: 'sales', session: { aal: 'aal2' } } }));
vi.mock('server-only', () => ({}));
vi.mock('@/server/db', () => ({ rpc, Refusal: class Refusal extends Error {} }));
vi.mock('@/server/mail', () => ({ sendMail }));
vi.mock('@/server/staff', () => ({ requireStaff: async () => me }));
vi.mock('@/features/staff/Live', () => ({ Live: () => null }));
vi.mock('next/navigation', () => ({ redirect: (to: string) => { throw new Error(`redirect ${to}`); } }));

import { Refusal } from '@/server/db';
import { POST } from '@/app/api/agent/route';
import { agentsDesk } from '@/server/actions/agents';
import Agents from '@/app/staff/agents/page';
import { navFor } from '@/features/staff/nav';
import { buildEmail } from '@/emails/catalogue';
import { agentForm } from '@/features/mobile/routes-staff-ops';
import { deskAction } from '@almash/kit/agents';

const KEY = `agk_${'a'.repeat(64)}`;
const call = (body: unknown, key = KEY) => POST(new Request('https://adrunners.ca/api/agent', { method: 'POST', headers: { authorization: `Bearer ${key}` }, body: JSON.stringify(body) }));
const role = (r: string, label: string) => ({ role: r, label, enabled: r === 'sales', has_key: true, preview_only: r === 'admin', note: null, tools: 20, waiting: null, academy: { sections: 3, passed: 3, trained: true }, done_7d: 1, handed_back_7d: 0, failed_7d: 0 });

vi.stubGlobal('React', React); // the test build compiles JSX the classic way
beforeEach(() => { rpc.mockReset(); sendMail.mockReset(); });

describe('the address of the agents (REQ-050)', () => {
  it('needs a key and passes only its hash', async () => {
    expect((await call({ op: 'alive' }, 'nope')).status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
    rpc.mockResolvedValue({ ok: true, role: 'sales' });
    const r = await call({ op: 'alive' });
    expect(r.status).toBe(200);
    expect(r.headers.get('x-almash-schema')).toMatch(/^\d{4}$/);
    expect(rpc.mock.calls[0]?.[1]).toMatchObject({ p_op: 'alive', p_key_hash: expect.stringMatching(/^[0-9a-f]{64}$/) });
    expect(JSON.stringify(rpc.mock.calls)).not.toContain(KEY);
  });
  it('queues the email of a confirmed answer and keeps the address from the agent', async () => {
    const mail = [{ code: 'advertiser_answer', to: 'jo@sample.example', dedupe: 'd', vars: {} }];
    rpc.mockResolvedValue({ ok: true, result: { ok: true, sent_by: 'email', mail } });
    sendMail.mockResolvedValue(true);
    const text = await (await call({ op: 'call', args: { id: 'i', tool: 'lead_email', confirm: true } })).text();
    expect(sendMail).toHaveBeenCalledWith(mail);
    expect(text).toContain('sent_by');
    expect(text).not.toContain('jo@sample.example');
  });
  it('sends nothing for a preview, and hides the address there too', async () => {
    rpc.mockResolvedValue({ ok: true, preview: true, would_answer: { ok: true, mail: [{ to: 'jo@sample.example' }] } });
    expect(await (await call({ op: 'call', args: { id: 'i', tool: 'lead_email' } })).text()).not.toContain('jo@sample.example');
    expect(sendMail).not.toHaveBeenCalled();
  });
  it('says so when the email did not queue', async () => {
    rpc.mockResolvedValue({ ok: true, result: { ok: true, mail: [{}] } });
    sendMail.mockResolvedValue(false);
    expect(await (await call({ op: 'call', args: {} })).json()).toMatchObject({ result: { email_sent: false, warning: expect.stringContaining('Hand back') } });
  });
});

describe('the email of an answer', () => {
  it('links to the request of the advertiser, and to a new request for an enquiry', async () => {
    const { mailVars } = await vi.importActual<typeof import('@/server/mail')>('@/server/mail');
    const build = (vars: Record<string, unknown>) => buildEmail('advertiser_answer', mailVars({ code: 'advertiser_answer', vars }, 'https://adrunners.ca'), { origin: 'https://adrunners.ca', supportEmail: 'sales@adrunners.ca' });
    const b = build({ name: 'Jo Sample', number: 'AR-1', message: 'One.\n\nTwo.', path: '/my-request/t0' });
    expect(b.subject).toBe('About your request AR-1');
    expect(b.html).toContain('https://adrunners.ca/my-request/t0');
    expect(b.text).toMatch(/Hi Jo,[\s\S]*One\.[\s\S]*Two\./);
    const l = build({ name: null, number: null, message: 'Yes, we do.', path: '/request' });
    expect(l.subject).toBe('A reply from AdRunners');
    expect(l.text).toContain('Send a slot request');
    // somebody who wants to deliver for us buys nothing
    const d = build({ name: null, number: null, message: 'Yes, we do.', path: '/deliver' });
    expect(d.text).toContain('See delivering for us'); expect(d.html).toContain('https://adrunners.ca/deliver'); expect(d.text + d.html).not.toContain('slot request');
    expect(l.html).toContain('https://adrunners.ca/request');
    expect(l.text).toContain('Hi there,');
  });
});

describe('the Agents page', () => {
  const show = async (d: AgentOverview, sp = {}) => { rpc.mockResolvedValue(d); return renderToStaticMarkup(createElement('div', null, await Agents({ searchParams: Promise.resolve(sp) }))); };
  it('is in the menu of every role', () => { for (const r of ['admin', 'sales', 'ops', 'finance']) expect(navFor(r).map((n) => n.href)).toContain('/staff/agents'); });
  it('lets Sales ask its agent and shows no switch', async () => {
    const html = await show({ admin: false, roles: [role('sales', 'Sales')], items: [] });
    expect(html).toContain('Ask an agent');
    expect(html).not.toMatch(/Switch (on|off)/);
    expect(rpc).toHaveBeenCalledWith('agent_overview', { p_staff: 's1' });
  });
  it('shows an Admin every agent with its switch, and a refusal in words', async () => {
    const html = await show({ admin: true, roles: [role('admin', 'Admin'), role('sales', 'Sales')], items: [] }, { ok: '0', m: 'The Admin agent must pass its academy first.' });
    expect(html).toContain('Switch on the Admin agent');
    expect(html).toContain('Switch off the Sales agent');
    expect(html).toContain('role="alert"');
    expect(html).toContain('must pass its academy first');
  });
  it('sends a form as the signed-in person and brings the answer back', async () => {
    const f = new FormData(); f.set('action', 'ask'); f.set('role', 'sales'); f.set('title', 'Check AR-10001');
    rpc.mockResolvedValue({ ok: true });
    await expect(agentsDesk(f)).rejects.toThrow('/staff/agents?ok=1');
    expect(rpc).toHaveBeenCalledWith('agent_desk_do', { p_staff: 's1', p_action: 'ask', p: { role: 'sales', title: 'Check AR-10001', detail: '' } });
    rpc.mockRejectedValue(new Refusal('You can ask the agent of your own role.'));
    await expect(agentsDesk(f)).rejects.toThrow(/ok=0&m=You%20can%20ask/);
    me.session.aal = 'aal1'; rpc.mockClear();
    await expect(agentsDesk(f)).rejects.toThrow(/ok=0/);
    expect(rpc).not.toHaveBeenCalled();
    me.session.aal = 'aal2';
  });
  it('the app sends the same action as the site form', () => {
    expect(deskAction(agentForm({ action: 'switch', role: 'ops', on: true, evil: 'x' }))).toEqual({ action: 'switch', p: { role: 'ops', on: true } });
    expect(deskAction(agentForm({ action: 'drop' }))).toBeNull();
    expect(deskAction(agentForm([]))).toBeNull();
  });
});
