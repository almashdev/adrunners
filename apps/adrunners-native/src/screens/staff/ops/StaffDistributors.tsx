import { useCallback } from 'react';
import { View } from 'react-native';
import { go } from '../../../nav';
import { Card, Columns, P } from '../../../ui';
import { space } from '../../../theme';
import type { RouteProps } from '../../registry';
import { staffApi } from '../session';
import { day } from '../words';
import { ActForm, Line, OpsPage, Panel, Rows, StaffBadge } from './parts';
import { centsToDollars, dollarsCents, opts, PAYOUT_METHOD } from './util';

interface Row { id: string; name: string; status: string; rate_per_1000_cents: number; payout_method: string; to_confirm: number; owed_cents: number; prepared: { id: string; amount_cents: number } | null; paid_cents: number; first_choice?: boolean }
interface List { to_confirm: number; owed_cents: number; prepared_cents: number; default_rate: number; runs: Array<{ id: string; run_date: string; area: string }>; rows: Row[] }

/** /staff/distributors: the people who deliver, drops to confirm, what is owed. Record a drop and add a distributor here. */
export function StaffDistributors({ path }: RouteProps) {
  const load = useCallback(() => staffApi.read<List>('distributors'), []);
  return (
    <OpsPage path={path.split('?')[0]!} title="Distributors" topics={['runs', 'money']} load={load}
      sub="Operations records each drop with its proof, someone else confirms it, Finance prepares the payout and an Admin sends the money by hand and records it.">
      {(d, reload, me) => <Body d={d} reload={reload} role={me.role} />}
    </OpsPage>
  );
}
function Body({ d, reload, role }: { d: List; reload: () => void; role: string }) {
  const admin = role === 'admin', ops = admin || role === 'ops';
  const active = d.rows.filter((r) => r.status !== 'ended');
  return (
    <Columns gap={space.m}>
      <P quiet>{`${d.to_confirm} ${d.to_confirm === 1 ? 'drop' : 'drops'} to confirm. Confirmed, not paid: ${dollarsCents(d.owed_cents)}. Prepared for an Admin to send: ${dollarsCents(d.prepared_cents)}.`}</P>
      <Rows rows={d.rows} empty="No distributors yet. Add the first one here." render={(r) => (
        <Card opens label={`Open ${r.name}`} onPress={() => go(`/staff/distributors/${r.id}`)}>
          <View style={{ gap: space.s }}>
            <Line sub={`${r.first_choice ? 'First choice for routes. ' : ''}${PAYOUT_METHOD[r.payout_method] ?? r.payout_method}. ${dollarsCents(r.rate_per_1000_cents)} per 1,000 doors. To confirm ${r.to_confirm}.${r.owed_cents ? ` Owed ${dollarsCents(r.owed_cents)}.` : ''}${r.prepared ? ` Prepared ${dollarsCents(r.prepared.amount_cents)}.` : ''} Paid ${dollarsCents(r.paid_cents)}`}>{r.name}</Line>
            <View style={{ flexDirection: 'row' }}><StaffBadge status={r.status === 'active' ? 'approved' : r.status} /></View>
          </View>
        </Card>)} />
      {ops ? (
        <>
          {active.length > 0 ? (
            <Panel title="Record a drop">
              <ActForm title="Record the drop" action="distributor_drop_add" onDone={reload}
                fields={[{ name: 'distributor_id', label: 'Distributor', kind: 'select', required: true, options: active.map((r) => ({ value: r.id, label: r.name })) },
                  { name: 'run_id', label: 'Run (optional)', kind: 'select', options: d.runs.map((r) => ({ value: r.id, label: `${r.run_date}, ${r.area}` })) },
                  { name: 'drop_on', label: 'Delivery date', kind: 'date', required: true }, { name: 'doors', label: 'Doors delivered', kind: 'number', required: true },
                  { name: 'proof', label: 'Where the proof is', required: true, max: 1000, hint: 'Photos in the run, GPS map, tracker sheet' }]} />
              <P quiet>Someone other than you confirms the drop before it is paid.</P>
            </Panel>) : null}
          <Panel title="Add a distributor">
            <ActForm title="Add the distributor" action="distributor_save" onDone={reload} initial={{ payout_method: 'etransfer', ...(admin ? { rate: centsToDollars(d.default_rate) } : {}) }}
              fields={[{ name: 'name', label: 'Name', required: true, max: 120 }, { name: 'email', label: 'Email (their statement link goes here)', kind: 'email', max: 200 }, { name: 'phone', label: 'Phone', kind: 'phone', max: 40 },
                { name: 'payout_method', label: 'Paid by', kind: 'select', options: opts(PAYOUT_METHOD) }, ...(admin ? [{ name: 'rate', label: 'Rate per 1,000 doors, dollars', kind: 'money' as const }] : [])]} />
            <P quiet>{admin ? 'Leave the rate as it is to use the standard rate.' : `New distributors start on the standard rate of ${dollarsCents(d.default_rate)} per 1,000 doors. An Admin can change it.`}</P>
          </Panel>
        </>) : null}
      <P quiet>{d.runs.length ? `Next run: ${d.runs[0]!.area}, ${day(d.runs[0]!.run_date)}` : ''}</P>
    </Columns>
  );
}
