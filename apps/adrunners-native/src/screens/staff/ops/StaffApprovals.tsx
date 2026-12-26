import { View } from 'react-native';
import { go } from '../../../nav';
import { Button, Columns, P, Pair } from '../../../ui';
import { space } from '../../../theme';
import type { RouteProps } from '../../registry';
import { staffApi } from '../session';
import { day, when } from '../words';
import { ActButton, Line, OpsPage, Panel } from './parts';
import { APPROVAL_WORD, dollarsCents } from './util';

interface Ask { id: string; booking_id: string; number: string; business_name: string | null; amount_cents: number; reason: string; status: string; asked_by: string | null; asked_by_id: string | null; changed_price?: boolean; refunded_cents?: number; decided_by: string | null; created_at: string; error: string | null; by_hand?: boolean }
interface Change { id: string; booking_id: string; number: string; business_name: string | null; what: string; run_date: string | null; note: string | null; refund_cents: number | null; created_at: string }

/** /staff/approvals: changes advertisers asked for, and refunds above the Finance limit (an Admin other than the asker decides). */
export function StaffApprovals({ path }: RouteProps) {
  const load = async () => {
    const [a, c] = await Promise.all([staffApi.read<Ask[]>('approvals'), staffApi.read<Change[]>('changes')]);
    return a.ok && c.ok ? { ok: true as const, data: { rows: a.data, changes: c.data } } : !a.ok ? a : (c as never);
  };
  return (
    <OpsPage path={path.split('?')[0]!} title="Approvals" topics={['bookings']} load={load}
      sub="Changes, extra runs and cancellations advertisers asked for, and refunds above the Finance limit (an Admin other than the person who asked, or who changed the price, approves each one).">
      {({ rows, changes }, reload, me) => {
        const waiting = rows.filter((a) => a.status === 'waiting'), past = rows.filter((a) => a.status !== 'waiting');
        return (
          <Columns gap={space.m}>
            <Panel title="Changes asked by advertisers">
              {changes.length === 0 ? <P quiet>Nothing is waiting. New requests appear here on their own.</P> : changes.map((c) => (
                <View key={c.id} style={{ gap: space.xs }}>
                  <Line sub={`${c.note ? `${c.note}. ` : ''}${c.refund_cents !== null ? `Refund by tier ${dollarsCents(c.refund_cents)}. ` : ''}Asked ${when(c.created_at).replace(/\.$/, '')}. Answer it on the slot booking.`}>{`${c.number}${c.business_name ? `, ${c.business_name}` : ''}: ${c.what}${c.run_date ? `, ${day(c.run_date)}` : ''}`}</Line>
                  <Button kind="quiet" title="Open the slot booking" onPress={() => go(`/staff/bookings/${c.booking_id}`)} />
                </View>))}
            </Panel>
            <Panel title="Refunds waiting">
              {waiting.length === 0 ? <P quiet>No refund is waiting. New ones appear here on their own.</P> : waiting.map((a) => (
                <View key={a.id} style={{ gap: space.xs }}>
                  <Line sub={`${a.reason}. Asked by ${a.asked_by ?? 'staff'}, ${when(a.created_at)}`}>{`${a.number}${a.business_name ? `, ${a.business_name}` : ''}: refund ${dollarsCents(a.amount_cents)}`}</Line>
                  {a.refunded_cents ? <P>{`Already refunded on this slot: ${dollarsCents(a.refunded_cents)}. Check that this is not the same money.`}</P> : null}
                  <Button kind="quiet" title="Open the slot booking" onPress={() => go(`/staff/bookings/${a.booking_id}`)} />
                  {me.role === 'admin' && a.asked_by_id !== me.id && !a.changed_price ? (
                    <Pair>
                      <ActButton kind="primary" label={a.by_hand ? 'Approve' : 'Approve and refund'} name="refund_decide" p={{ id: a.id, approve: 'true', amount_cents: String(a.amount_cents) }} confirm={a.by_hand ? `Send ${dollarsCents(a.amount_cents)} back by hand, then record it on the booking.` : `Refund ${dollarsCents(a.amount_cents)} to the card now.`} onDone={reload} />
                      <ActButton label="Decline" name="refund_decide" p={{ id: a.id, approve: 'false' }} confirm="Decline this refund." onDone={reload} />
                    </Pair>) : <P quiet>{a.changed_price ? 'You changed this price: another Admin approves the refund.' : a.asked_by_id === me.id ? 'You asked: another Admin approves it.' : 'An Admin decides.'}</P>}
                </View>))}
            </Panel>
            {past.length > 0 ? <Panel title="Decided">{past.map((a) => <P key={a.id} quiet>{`${a.number}: ${dollarsCents(a.amount_cents)}, ${a.by_hand && a.status === 'approved' ? 'Approved, an Admin sends it by hand and records it on the booking' : APPROVAL_WORD[a.status] ?? a.status}${a.decided_by ? ` by ${a.decided_by}` : ''}${a.error ? ` (${a.error})` : ''}`}</P>)}</Panel> : null}
          </Columns>);
      }}
    </OpsPage>
  );
}
