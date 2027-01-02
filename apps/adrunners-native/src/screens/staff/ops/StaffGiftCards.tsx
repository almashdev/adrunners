import { useCallback } from 'react';
import { go } from '../../../nav';
import { Badge, Button, Columns, P } from '../../../ui';
import { space } from '../../../theme';
import type { RouteProps } from '../../registry';
import { staffApi } from '../session';
import { day, when } from '../words';
import { ActForm, Facts, OpsPage, Panel, StaffBadge } from './parts';
import { SideMoney, type SidePay } from './SideParts';
import { dollarsCents } from './util';

const MOVE: Record<string, string> = { load: 'Paid', use: 'Used on a slot', back: 'Back on the card', out: 'Taken off the card' };
interface Card extends SidePay { id: string; number: string; status: string; held: boolean; amount_cents: number; balance_cents: number; owed_cents: number; buyer_name: string; buyer_email: string; to_name: string | null; to_email: string | null; send_on: string | null; created_at: string; code_end: string; close_reason: string | null; etransfer: { status: string } | null; moves: Array<{ at: string; kind: string; cents: number; left_cents: number }> }

/** /staff/gift-cards: every card, what is left on it, and what we owe on them together. Staff never see a whole code. */
export function StaffGiftCards({ path }: RouteProps) {
  const load = useCallback(() => staffApi.read<{ on: boolean; unused_cents: number; books_cents: number; rows: Card[] }>('gift_cards'), []);
  return (
    <OpsPage path={path.split(/[?#]/)[0]!} title="Gift cards" topics={['money']} load={load}
      head={(v) => ({ lead: v.on ? 'On sale on the website and in the app.' : 'Not on sale. An Admin turns them on under Settings, Payments.', tiles: v.rows.length ? [{ label: 'Not used yet', value: dollarsCents(v.unused_cents) }, { label: 'Ready to use', value: v.rows.filter((g) => g.status === 'active' && g.balance_cents > 0).length }, { label: 'Not paid yet', value: v.rows.filter((g) => g.status === 'waiting').length }] : [] })}>
      {(v, reload, me) => (
        <Columns gap={space.m}>
          <P quiet>What is not used yet is money we owe. It is counted as income only when a slot is paid with it.</P>
          {v.rows.length === 0 ? <Panel><P quiet>No gift cards yet.</P></Panel> : v.rows.map((g) => (
            <Panel key={g.id} title={g.number}>
              {g.held ? <Badge kind="warn">On hold</Badge> : g.status === 'active' && !g.balance_cents ? <Badge kind="quiet">Used up</Badge> : <StaffBadge status={g.status} />}
              <Facts rows={[['Left', `${dollarsCents(g.balance_cents)} of ${dollarsCents(g.amount_cents)}`], ['From', `${g.buyer_name}, ${g.buyer_email}`], ['For', [g.to_name, g.to_email].filter(Boolean).join(', ')], ['Goes out', day(g.send_on)], ['Ordered', day(g.created_at)], ['Code ends in', g.code_end], ['Closed', g.close_reason]]} />
              {g.etransfer?.status === 'waiting' ? <Button kind="quiet" title="An e-Transfer is on its way: Reconciliation" onPress={() => go('/staff/reconciliation')} /> : null}
              <SideMoney s={g} number={g.number} owed={g.owed_cents} admin={me.role === 'admin'} onDone={reload} refund={g.extra_cents > 0 ? { cents: 0, whole: false, what: 'Send back what was too much' } : g.status === 'active' && g.balance_cents === g.amount_cents ? { cents: g.balance_cents, whole: true, what: 'Refund this unused card' } : g.status === 'waiting' ? { cents: 0, whole: false, what: 'Send back what was paid' } : null} />
              {g.moves.filter((m) => m.kind !== 'load').map((m) => <P key={m.at + m.kind} quiet>{`${when(m.at)}: ${MOVE[m.kind] ?? m.kind}, ${dollarsCents(m.cents)}. ${dollarsCents(m.left_cents)} left.`}</P>)}
              {g.status === 'active' && g.balance_cents > 0 ? <ActForm title="Send the card again" action="gift_act" extra={{ id: g.id, what: 'send' }} send="Email the card" initial={{ to_email: g.to_email ?? g.buyer_email }} fields={[{ name: 'to_email', label: 'To', kind: 'email', required: true, max: 200, hint: 'Whoever has the code can use it. Check the address with the buyer first.' }]} onDone={reload} /> : null}
              {g.status === 'waiting' && !g.payments.some((y) => y.status === 'succeeded' && y.cents > y.refunded_cents) ? <ActForm title="Close this order" action="gift_act" extra={{ id: g.id, what: 'cancel' }} send="Close it" fields={[{ name: 'reason', label: 'Why', required: true, max: 300 }]} onDone={reload} /> : null}
            </Panel>))}
        </Columns>)}
    </OpsPage>
  );
}
