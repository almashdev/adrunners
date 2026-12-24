import { useCallback } from 'react';
import { View } from 'react-native';
import { go } from '../../../nav';
import { Button } from '../../../ui';
import { space } from '../../../theme';
import type { RouteProps } from '../../registry';
import { staffApi } from '../session';
import { day } from '../words';
import { ActButton, ActForm, Line, OpsPage, Panel, Rows, StaffBadge } from './parts';
import { RUN_MOVE } from './util';

interface Run { id: string; area: string; run_date: string; status: string; capacity: number; open_slots: number; notes: string | null; next: string[]
  bookings: Array<{ id: string; number: string; status: string; business_name: string | null; industry: string | null; artwork_status: string }> }

/** /staff/runs: one shared run per area per month. Admin and Operations move a run along and set its slots. */
export function StaffRuns({ path }: RouteProps) {
  const load = useCallback(() => staffApi.read<Run[]>('runs'), []);
  return (
    <OpsPage path={path.split('?')[0]!} title="Runs" sub="One shared run per area per month. One business per industry on each run." topics={['runs', 'bookings']} load={load}>
      {(runs, reload, me) => (
        <Rows rows={runs} empty="No runs yet. The coming months are planned each night." render={(r) => (
          <Panel title={`${r.area}, ${day(r.run_date)}`}>
            <View style={{ flexDirection: 'row', gap: space.s, alignItems: 'center' }}><StaffBadge status={r.status} /><Line>{`${r.capacity - r.open_slots} of ${r.capacity} slots booked`}</Line></View>
            {r.bookings.map((b) => (
              <View key={b.id} style={{ gap: space.xs }}>
                <Button kind="quiet" title={`${b.number}, ${b.business_name ?? ''}${b.industry ? `, ${b.industry}` : ''}`} onPress={() => go(`/staff/bookings/${b.id}`)} />
                <View style={{ flexDirection: 'row', gap: space.s }}><StaffBadge status={b.status} /><StaffBadge status={b.artwork_status} /></View>
              </View>))}
            {me.role === 'admin' || me.role === 'ops' ? (
              <>
                <Button kind="quiet" title="Routes of this run" onPress={() => go(`/staff/routes?run=${r.id}`)} />
                {r.next.map((to) => <ActButton key={to} kind="primary" label={RUN_MOVE[to] ?? to} name="run_move" p={{ id: r.id, to }} confirm="Move this run to the next step." onDone={reload} />)}
                <ActForm title="Save slots" action="run_set" extra={{ id: r.id }} initial={{ capacity: String(r.capacity), notes: r.notes ?? '' }} fields={[{ name: 'capacity', label: 'Slots', kind: 'number', required: true }, { name: 'notes', label: 'Notes', kind: 'textarea', max: 1000 }]} onDone={reload} />
              </>) : null}
          </Panel>)} />)}
    </OpsPage>
  );
}
