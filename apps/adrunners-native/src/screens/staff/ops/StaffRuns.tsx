import { useState } from 'react';
import { Text, View } from 'react-native';
import { go } from '../../../nav';
import { Icon } from '../../../icons';
import { Button, Empty, H2, Pressy, useTheme } from '../../../ui';
import { radius, space, type } from '../../../theme';
import type { RouteProps } from '../../registry';
import { staffApi } from '../session';
import { day } from '../words';
import { ActForm, Fill, OpsPage, Pick } from './parts';
import { addMonths, monthName, pathQuery, RUN_SHOW, runShown, type PlanRun } from './util';
import { RunWaitlist } from './StaffResults';

interface Plan { from: string; areas: Array<{ id: string; name: string; active: boolean }>; runs: PlanRun[] }

/** /staff/runs: six months of runs by month, each with how full it is. Filter by area and by what needs work; open one for its page. */
export function StaffRuns({ path }: RouteProps) {
  const asked = pathQuery(path, 'from');
  const [from, setFrom] = useState<string | null>(/^20\d{2}-(0[1-9]|1[0-2])$/.test(asked) ? asked : null);
  const [area, setArea] = useState('');
  const [show, setShow] = useState('');
  return (
    <OpsPage key={from ?? 'now'} path="/staff/runs" title="Runs" sub="One shared run per area per month. One business per industry on each run." topics={['runs', 'bookings']} load={() => staffApi.read<Plan>('runs_plan', from ? { from } : {})}>
      {(p, reload, me) => {
        const runs = p.runs.filter((r) => (!area || r.area_id === area) && runShown(r, show)), months = Array.from({ length: 6 }, (_, i) => addMonths(p.from, i));
        return (
          <View style={{ gap: space.m }}>
            <Pick label="Area" on={area} onPick={setArea} items={[{ id: '', label: 'All areas' }, ...p.areas.map((a) => ({ id: a.id, label: a.name }))]} />
            <Pick label="Show" on={show} onPick={setShow} items={RUN_SHOW.map(([id, label]) => ({ id, label }))} />
            {me.role === 'admin' || me.role === 'ops' ? (
              <ActForm title="Add a run" action="run_add" send="Add the run" initial={{ area_id: area }} onDone={reload}
                fields={[{ name: 'area_id', label: 'Area', kind: 'select', required: true, options: p.areas.filter((a) => a.active).map((a) => ({ value: a.id, label: a.name })) }, { name: 'run_date', label: 'Run date', kind: 'date', required: true, hint: '2027-02-15' },
                  { name: 'capacity', label: 'Slots (empty uses the usual number)', kind: 'number' }, { name: 'anyway', label: 'Add it even when the area has a run that month', kind: 'switch' }]} />) : null}
            <RunWaitlist role={me.role} />
            {runs.length === 0 ? <Empty title="No run matches" body={area || show ? 'Pick another area, or show all runs.' : 'The coming months are planned each night, or add one above.'} /> : months.map((m) => {
              const mine = runs.filter((r) => r.run_date.startsWith(m));
              return mine.length ? <View key={m} style={{ gap: space.s }}><H2>{monthName(m)}</H2>{mine.map((r) => <RunRow key={r.id} r={r} />)}</View> : null;
            })}
            <View style={{ flexDirection: 'row', gap: space.s }}>
              <View style={{ flex: 1 }}><Button kind="quiet" title="Six months back" onPress={() => setFrom(addMonths(p.from, -6))} /></View>
              <View style={{ flex: 1 }}><Button kind="quiet" title="Six months ahead" onPress={() => setFrom(addMonths(p.from, 6))} /></View>
            </View>
          </View>);
      }}
    </OpsPage>
  );
}

function RunRow({ r }: { r: PlanRun }) {
  const { c } = useTheme();
  const words = [r.print?.late ? 'Prints late' : '', r.open_proofs > 0 ? `${r.open_proofs} ${r.open_proofs === 1 ? 'proof' : 'proofs'} to finish` : '', r.asked > 0 ? `${r.asked} asked` : ''].filter(Boolean).join(', ');
  const edge = r.fill === 'full' ? c.ok : r.fill === 'filling' ? c.accent : r.fill === 'printing' || r.fill === 'out' ? c.warn : c.line;
  return (
    <Pressy role="link" label={`${r.area}, ${day(r.run_date)}, ${r.fill_word}, ${r.booked} of ${r.capacity} booked${words ? `, ${words}` : ''}`} onPress={() => go(`/staff/runs/${r.id}`)}>
      <View style={{ borderWidth: 1, borderColor: edge, borderStyle: r.fill === 'skipped' ? 'dashed' : 'solid', backgroundColor: c.card, borderRadius: radius.outer, padding: space.m, flexDirection: 'row', alignItems: 'center', gap: space.s }}><View style={{ flex: 1, minWidth: 0, gap: space.s }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: space.s }}><Text style={{ color: c.text, fontSize: type.body, fontWeight: '700', flexShrink: 1 }}>{r.area}, {day(r.run_date)}</Text><Text style={{ color: c.text2, fontSize: type.small }}>{r.fill_word}</Text></View>
        {r.fill === 'skipped' ? null : <Fill booked={r.booked} capacity={r.capacity} />}
        {words ? <Text style={{ color: c.text, fontSize: type.small, fontWeight: '600' }}>{words}</Text> : null}
      </View><Icon name="chevron-right" size={18} color={c.text2} /></View>
    </Pressy>
  );
}
