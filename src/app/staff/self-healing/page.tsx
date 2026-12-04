import '@almash/kit/learn/learn.css';
import type { HealStatus } from '@almash/kit/heal';
import { SelfHealing } from '@almash/kit/heal/ui';
import { requireLearnAdmin } from '@/features/learn/server';
import { rpc } from '@/server/db';
import { healResolve, healSaveFix, healToggle } from '@/server/actions/heal';

// Admin > Self-healing (0045; reference platform release 50, 4800): what the site fixed by itself, what it could not, and
// the fix library. Admins only: no staff role sees site health.
export const metadata = { title: 'Self-healing', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';
export default async function SelfHealingPage({ searchParams }: { searchParams: Promise<{ ok?: string; m?: string }> }) {
  const me = await requireLearnAdmin('/staff/self-healing');
  const sp = await searchParams;
  const status = await rpc<HealStatus>('heal_status', { p_by: me.id, p: {} });
  return <SelfHealing status={status} resolve={healResolve} saveFix={healSaveFix} toggle={healToggle} notice={sp.m ? { ok: sp.ok === '1', message: sp.m.slice(0, 300) } : null} />;
}
