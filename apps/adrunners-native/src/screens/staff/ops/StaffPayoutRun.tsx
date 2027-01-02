import { useCallback } from 'react';
import { View } from 'react-native';
import { go } from '../../../nav';
import { Button, P } from '../../../ui';
import { space } from '../../../theme';
import type { RouteProps } from '../../registry';
import { staffApi } from '../session';
import { day, when } from '../words';
import { ActButton, Disclose, Line, OpsPage, Panel } from './parts';
import { dollarsCents } from './util';

interface View0 { total_cents: number; bank_on: boolean; asked: boolean; due: Array<{ kind: string; party_id: string; name: string; method: string | null; send_to: string | null; amount_cents: number; tips_cents: number; payout_id: string | null; later_cents: number; left_out: boolean }>
  runs: Array<{ id: string; number: string; approved_at: string; approved_by: string | null; amount_cents: number; items: Array<{ id: string; amount_cents: number; kind: string; name: string; status: string; bank: string | null; paid_on: string | null; method: string | null; reference: string | null; url: string }> }> }
// the words of src/features/staff/payout-run.ts on the website
const PARTY: Record<string, string> = { distributor: 'Distributor', partner: 'Referral partner', staff: 'Tips of our team' };
const PAY_WAY: Record<string, string> = { etransfer: 'e-Transfer', cheque: 'Cheque', bank: 'Bank transfer', cash: 'Cash', payroll: 'With their pay', other: 'Another way' };
const ITEM_STATE: Record<string, string> = { prepared: 'To pay', paid: 'Paid', cancelled: 'Cancelled', changed: 'In a later run' };

/** /staff/payout-run: everybody who is due money. An Admin approves it once; approving prepares each payout and sends nothing. */
export function StaffPayoutRun({ path }: RouteProps) {
  const on = new URLSearchParams(path.split('?')[1] ?? '').get('on');
  const load = useCallback(() => staffApi.read<View0>('payout_run'), []);
  return (
    <OpsPage path={path.split('?')[0]!} title="Payout run" topics={['money']} load={load} sub="Everybody we owe, on one page: distributors, referral partners and the sales share of tips. Approving a run prepares each payout. No money leaves by itself.">
      {(v, reload, me) => (
        <View style={{ gap: space.m }}>
          <Panel title={`Due now: ${dollarsCents(v.total_cents)}`}>
            {v.due.length === 0 ? <P quiet>Nobody is owed money now. Confirmed drops, approved fees and tips show here at once.</P> : v.due.map((d) => (
              <View key={`${d.kind}-${d.party_id}`} style={{ gap: space.xs }}>
                <Line sub={`${PARTY[d.kind] ?? d.kind}. ${PAY_WAY[d.method ?? ''] ?? 'Another way'}${d.send_to ? ` to ${d.send_to}` : ''}.${d.kind === 'distributor' && d.tips_cents ? ` ${dollarsCents(d.tips_cents)} of it is tips.` : ''}${d.payout_id ? ' Already prepared.' : ''}${d.later_cents > 0 ? ` ${dollarsCents(d.later_cents)} more waits for the next run.` : ''}`}>{`${d.name}: ${dollarsCents(d.amount_cents)}${d.left_out ? ', kept for later' : ''}`}</Line>
                <ActButton label={d.left_out ? 'Put back' : 'Leave for later'} name="payout_run_act" p={{ what: d.left_out ? 'put_back' : 'leave', kind: d.kind, id: d.party_id }} onDone={reload} />
              </View>))}
            {v.total_cents > 0 ? (me.role === 'admin'
              ? <ActButton kind="primary" label={`Approve ${dollarsCents(v.total_cents)}`} name="payout_run_approve" p={{ amount_cents: String(v.total_cents) }} confirm={`This prepares each payout. ${v.bank_on ? 'You then send each one through the bank, or by hand and record it.' : 'You then send each one by hand and record it.'}`} onDone={reload} />
              : v.asked ? <P>An Admin has a To do to approve it.</P> : <ActButton kind="primary" label="Ask an Admin to approve it" name="payout_run_act" p={{ what: 'ask' }} onDone={reload} />) : null}
          </Panel>
          {v.runs.map((r) => (
            <Panel key={r.id} title={`${r.number}: ${dollarsCents(r.amount_cents)}`}>
              <P quiet>{`Approved ${when(r.approved_at)}${r.approved_by ? ` by ${r.approved_by}` : ''}. ${r.items.filter((i) => i.status === 'paid').length} of ${r.items.length} paid.`}</P>
              <Disclose title="Each payout" open={r.id === on || r.items.some((i) => i.status === 'prepared')}>
                {r.items.map((i) => (
                  <View key={i.id} style={{ gap: space.xs }}>
                    <Line sub={`${PARTY[i.kind] ?? i.kind}, ${PAY_WAY[i.method ?? ''] ?? 'another way'}${i.paid_on ? `, ${day(i.paid_on)}` : ''}${i.reference ? `, ${i.reference}` : ''}${i.bank ? ', with the bank' : ''}`}>{`${i.name}: ${dollarsCents(i.amount_cents)}, ${ITEM_STATE[i.status] ?? i.status}`}</Line>
                    {i.status === 'prepared' ? <Button kind="quiet" title={`Open ${i.name}`} onPress={() => go(i.url)} /> : null}
                  </View>))}
              </Disclose>
            </Panel>))}
        </View>)}
    </OpsPage>
  );
}
