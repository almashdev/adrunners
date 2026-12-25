'use server';
import { redirect } from 'next/navigation';
import { deskAction } from '@almash/kit/agents';
import { agentsAct } from '@/server/agents';
import { requireStaff } from '@/server/staff';

// The forms of the Agents page (REQ-050): the staff id is the signed-in person's; the database decides who may do what.
export async function agentsDesk(f: FormData): Promise<void> {
  const me = await requireStaff('/staff/agents');
  const r = await agentsAct({ id: me.id, aal: me.session.aal }, deskAction(f));
  redirect(`/staff/agents?ok=${r.ok ? 1 : 0}&m=${encodeURIComponent(r.message)}`);
}
