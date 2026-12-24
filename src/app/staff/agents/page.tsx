import '@almash/kit/agents/agents.css';
import type { CSSProperties } from 'react';
import { AgentsPanel } from '@almash/kit/agents/view';
import { Live } from '@/features/staff/Live';
import { Title } from '@/features/staff/ui';
import { agentsDesk } from '@/server/actions/agents';
import { agentsOverview } from '@/server/agents';
import { requireStaff } from '@/server/staff';

// REQ-050: one agent for each staff role. Staff ask their own agent; an Admin sees all of them and switches them on or off.
export const metadata = { title: 'Agents', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';
const COLOURS = { '--akag-ink': 'var(--black)', '--akag-muted': 'var(--mid)', '--akag-line': 'var(--border-color)', '--akag-surface': 'var(--white)', '--akag-accent': 'var(--brand-dark)', '--akag-radius': '12px' } as CSSProperties;

export default async function Agents({ searchParams }: { searchParams: Promise<{ ok?: string; m?: string }> }) {
  const me = await requireStaff('/staff/agents');
  const [sp, d] = [await searchParams, await agentsOverview(me.id)];
  return (
    <>
      <Live topics={['todos']} />
      <Title sub="Agents answer and check ordinary work. A person decides everything else.">Agents</Title>
      <div style={COLOURS}><AgentsPanel d={d} act={agentsDesk} notice={sp.m ? { text: sp.m.slice(0, 300), bad: sp.ok !== '1' } : null} /></div>
    </>
  );
}
