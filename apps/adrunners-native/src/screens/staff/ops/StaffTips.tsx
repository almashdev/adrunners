import { useCallback } from 'react';
import { View } from 'react-native';
import { go } from '../../../nav';
import { Button, P } from '../../../ui';
import { space } from '../../../theme';
import type { RouteProps } from '../../registry';
import { staffApi } from '../session';
import { day } from '../words';
import { StaffGate } from '../StaffGate';
import { ActForm, Line, OpsPage, Panel } from './parts';
import { dollarsCents, opts } from './util';

interface View0 { on: boolean; sales_share_bp: number; distributors_cents: number; waiting_cents: number; staff: Array<{ id: string; name: string; owed_cents: number; tips: number }>
  tips: Array<{ id: string; booking_id: string; number: string; business_name: string | null; paid_at: string; amount_cents: number; refunded_cents: number; shares: Array<{ name: string; cents: number }> }>
  payouts: Array<{ id: string; name: string; amount_cents: number; method: string; reference: string | null; paid_on: string }> }
const HOW: Record<string, string> = { payroll: 'With their pay', etransfer: 'e-Transfer', cheque: 'Cheque', bank: 'Bank transfer', cash: 'Cash', other: 'Another way' };

interface Mine { on: boolean; sales_share_bp: number; owed_cents: number; tips: Array<{ id: string; booking_id: string; number: string; paid_at: string; cents: number }>; payouts: Array<{ id: string; amount_cents: number; method: string; reference: string | null; paid_on: string }> }

/** /staff/tips for a salesperson: their own tips and nobody else's. */
function YourTips({ path }: RouteProps) {
  const load = useCallback(() => staffApi.read<Mine>('my_tips'), []);
  return (
    <OpsPage path={path.split('?')[0]!} title="Your tips" topics={['money']} load={load}>
      {(v) => (
        <View style={{ gap: space.m }}>
          <P quiet>{v.on ? `After delivery an advertiser can leave a tip: ${v.sales_share_bp / 100} percent of it is yours when you are the salesperson on the booking.` : 'Tips are off for now.'}</P>
          <Panel title="Owed to you"><P>{`${dollarsCents(v.owed_cents)} ${v.owed_cents < 0 ? 'was paid to you before a refund. It comes off your next tips.' : v.owed_cents > 0 ? 'An Admin sends it to you, for example with your pay.' : 'is waiting to be sent.'}`}</P></Panel>
          <Panel title="Each tip">
            {v.tips.length === 0 ? <P quiet>No tips yet. Each one appears here with your part of it.</P> : v.tips.map((t) => (
              <View key={t.id} style={{ gap: space.xs }}>
                <Line>{`${day(t.paid_at)}: ${dollarsCents(t.cents)}`}</Line>
                <Button kind="quiet" title={`Open ${t.number}`} onPress={() => go(`/staff/bookings/${t.booking_id}`)} />
              </View>))}
          </Panel>
          {v.payouts.length > 0 ? <Panel title="Sent to you">{v.payouts.map((o) => <P key={o.id} quiet>{`${day(o.paid_on)}: ${dollarsCents(o.amount_cents)}, ${HOW[o.method] ?? o.method}${o.reference ? `, ${o.reference}` : ''}`}</P>)}</Panel> : null}
        </View>)}
    </OpsPage>
  );
}

/** /staff/tips: a salesperson reads their own, Finance and Admins everybody's. */
export function StaffTips(r: RouteProps) {
  return <StaffGate path={r.path.split('?')[0]!}>{(me) => (me.role === 'sales' ? <YourTips {...r} /> : <AllTips {...r} />)}</StaffGate>;
}

/** What each salesperson is owed, the distributors' part and every tip with its split. Nothing here moves money. */
function AllTips({ path }: RouteProps) {
  const load = useCallback(() => staffApi.read<View0>('tips'), []);
  return (
    <OpsPage path={path.split('?')[0]!} title="Tips" topics={['money']} load={load}>
      {(v, reload, me) => (
        <View style={{ gap: space.m }}>
          <P quiet>{v.on ? `After delivery an advertiser can leave a tip: ${v.sales_share_bp / 100} percent goes to the salesperson, ${100 - v.sales_share_bp / 100} percent to the distributor. No HST is added and AdRunners keeps none of it.` : 'Tips are off. An Admin turns them on under Settings.'}</P>
          <Panel title="Owed to salespeople">
            {v.staff.length === 0 ? <P quiet>Nothing is owed.</P> : v.staff.map((s) => (
              <View key={s.id} style={{ gap: space.xs }}>
                <Line sub={s.owed_cents < 0 ? 'Paid out before a refund. It comes off their next tips.' : `From ${s.tips} ${s.tips === 1 ? 'tip' : 'tips'}.`}>{`${s.name}: ${dollarsCents(s.owed_cents)}`}</Line>
                {s.owed_cents > 0 ? (me.role === 'admin' ? <ActForm title="Record it as sent" action="tip_staff_paid" extra={{ id: s.id, amount_cents: String(s.owed_cents) }} initial={{ method: 'payroll' }} fields={[{ name: 'method', label: 'How it was sent', kind: 'select', options: opts(HOW), required: true }, { name: 'reference', label: 'Reference', max: 120 }]} onDone={reload} /> : <P quiet>An Admin sends it and records it here.</P>) : null}
              </View>))}
          </Panel>
          <Panel title="Distributors">
            <P>{`${dollarsCents(v.distributors_cents)} is owed to distributors. It joins each one's next payout.`}</P>
            {v.waiting_cents > 0 ? <P>{`${dollarsCents(v.waiting_cents)} waits until Operations confirms who delivered the run.`}</P> : null}
            <Button kind="quiet" title="Open distributors" onPress={() => go('/staff/distributors')} />
          </Panel>
          <Panel title="Tips">
            {v.tips.length === 0 ? <P quiet>No tips yet. Each one appears here with its split.</P> : v.tips.map((t) => (
              <View key={t.id} style={{ gap: space.xs }}>
                <Line sub={t.shares.length ? t.shares.map((s) => `${s.name} ${dollarsCents(s.cents)}`).join(', ') : 'Waiting'}>{`${day(t.paid_at)}: ${dollarsCents(t.amount_cents)}${t.refunded_cents ? `, refunded ${dollarsCents(t.refunded_cents)}` : ''}${t.business_name ? `, ${t.business_name}` : ''}`}</Line>
                <Button kind="quiet" title={`Open ${t.number}`} onPress={() => go(`/staff/bookings/${t.booking_id}`)} />
              </View>))}
          </Panel>
          {v.payouts.length > 0 ? <Panel title="Sent to salespeople">{v.payouts.map((o) => <P key={o.id} quiet>{`${day(o.paid_on)}: ${o.name}, ${dollarsCents(o.amount_cents)}, ${HOW[o.method] ?? o.method}${o.reference ? `, ${o.reference}` : ''}`}</P>)}</Panel> : null}
        </View>)}
    </OpsPage>
  );
}
