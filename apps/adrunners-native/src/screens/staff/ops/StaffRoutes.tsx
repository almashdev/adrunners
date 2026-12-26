import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { go } from '../../../nav';
import { Button, Card, H2, P } from '../../../ui';
import { space } from '../../../theme';
import { Chips } from '../../account/controls';
import type { RouteProps } from '../../registry';
import { staffApi } from '../session';
import { day } from '../words';
import { ActForm, OpsPage, Rows } from './parts';
import { personOptions, ROUTE_FIELDS, RouteBadges } from './RouteForm';
import { dueLine, SHOW, shown, type Person, type Show, type StaffRouteRow } from './routes';
import { pathQuery } from './util';

interface Data { today: string; routes: StaffRouteRow[]; distributors: Person[]; runs: Array<{ id: string; run_date: string; area: string; status: string; routes: number; doors: number }> }

/** /staff/routes: a run split into routes; what is unassigned, due today, late or waiting for a review. */
export function StaffRoutes({ path }: RouteProps) {
  const run = /^[0-9a-f-]{36}$/.test(pathQuery(path, 'run')) ? pathQuery(path, 'run') : '';
  const load = useCallback(() => staffApi.read<Data>('routes', run ? { run } : {}), [run]);
  return (
    <OpsPage path="/staff/routes" title="Routes" sub="Split a run into routes, offer each to a distributor, then check the photos." topics={['runs']} load={load}>
      {(d, reload) => <Body d={d} run={run} start={pathQuery(path, 'show')} reload={reload} />}
    </OpsPage>
  );
}
function Body({ d, run, start, reload }: { d: Data; run: string; start: string; reload: () => void }) {
  const [show, setShow] = useState<Show | null>(start in SHOW ? (start as Show) : null);
  const one = d.runs.find((r) => r.id === run), open = d.runs.filter((r) => r.status !== 'done');
  const list = d.routes.filter((r) => (run && !show ? true : shown(r, show ?? 'open', d.today)));
  const first = one && one.run_date >= d.today ? one.run_date : d.today;
  return (
    <View style={{ gap: space.m }}>
      {one ? <><P>{`${one.area}, ${day(one.run_date)}: ${one.routes} ${one.routes === 1 ? 'route' : 'routes'}, ${one.doors.toLocaleString('en-CA')} doors planned.`}</P><Button kind="quiet" title="See every run" onPress={() => go('/staff/routes')} /></> : null}
      <Chips label="Which routes" value={show ?? (run ? '' : 'open')} onChange={setShow} options={(Object.keys(SHOW) as Show[]).map((s) => ({ id: s, label: `${SHOW[s]} (${d.routes.filter((r) => shown(r, s, d.today)).length})` }))} />
      {open.length ? (
        <ActForm title="Add a route" send="Add the route" action="route_save" onDone={reload} initial={{ run_id: run, due_from: first, due_to: first, distributor_id: '' }}
          fields={[{ name: 'run_id', label: 'Run', kind: 'select', required: true, options: open.map((r) => ({ value: r.id, label: `${r.area}, ${day(r.run_date)}` })) }, ...ROUTE_FIELDS, { name: 'distributor_id', label: 'Offer it to (optional)', kind: 'select', options: personOptions(d.distributors) }]} />
      ) : <P quiet>No open run in the coming 60 days.</P>}
      <Rows rows={list} empty="No routes here." render={(r) => (
        <Card opens onPress={() => go(`/staff/routes/${r.id}`)}>
          <View style={{ gap: space.xs }}>
            <H2>{r.name}</H2><RouteBadges r={r} />
            <P quiet>{`${r.hood}, ${r.area}. ${(r.doors_done ?? r.doors_planned).toLocaleString('en-CA')} doors${r.doors_done ? '' : ' planned'}. ${dueLine(r)}`}</P>
            <P>{`${r.distributor ?? 'Nobody yet'}${r.photos ? `, ${r.photos} photos` : ''}${r.problems ? `, ${r.problems} ${r.problems === 1 ? 'note' : 'notes'}` : ''}`}</P>
          </View>
        </Card>)} />
    </View>
  );
}
