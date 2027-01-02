import { useEffect, useState } from 'react';
import { Image, View } from 'react-native';
import { go } from '../../../nav';
import { FilePicks } from '../../../FilePicks';
import { uploads } from '../../../uploads';
import { Badge, Button, HeadBadges, Note, P, Pressy, Said, success, Tiles, useTheme, useWide } from '../../../ui';
import { radius, space } from '../../../theme';
import { Dots } from '../../Dots';
import type { RouteProps } from '../../registry';
import { staffApi } from '../session';
import { day, when } from '../words';
import { FILES } from './api';
import { headers, openOutside, openStaffFile, staffSource, uploadFile } from './native';
import { ActButton, ActForm, FileButton, Line, OpsPage, Panel } from './parts';
import { personOptions, ROUTE_FIELDS, RouteBadges } from './RouteForm';
import { dueLine, EVENT, PROBLEM, scatter, spot, type Person, type StaffRouteRow } from './routes';
import { dollarsCents, mapProblem } from './util';

interface Shot { id: string; taken_at: string; lat: number | null; lng: number | null; accuracy_m: number | null; shared: boolean; picked?: boolean; seen_before: boolean }
interface View0 extends StaffRouteRow { instructions: string | null; streets: string | null; map: string | null; finish_note: string | null; back_reason: string | null; start_lat: number | null; start_lng: number | null; photos_needed: number; other_drop: boolean;
  drop: { status: string; amount_cents: number; rate_per_1000_cents: number } | null; distributors: Person[]; photo_list: Shot[]; problem_list: Array<{ kind: string; note: string | null; at: string; lat: number | null; lng: number | null }>; events: Array<{ kind: string; who: string; note: string | null; at: string }> }

/** /staff/routes/[id]: who has it, its proof (photos, times, places, notes) and the review. Confirming it confirms its drop. */
export function StaffRoute({ params }: RouteProps) {
  const id = params.id ?? '';
  return (
    <OpsPage path="/staff/routes" title="Route" topics={['runs']} load={() => staffApi.read<View0>('route', { id })}
      head={(r) => ({ eyebrow: 'Route', title: r.name, lead: `${r.hood}. ${r.area} run of ${day(r.run_date)}. Due ${dueLine(r)}.`, children: <HeadBadges>{r.late ? <Badge kind="bad">Late</Badge> : null}<RouteBadges r={{ status: r.status, late: false }} /></HeadBadges> })}>
      {(r, reload) => <Body r={r} reload={reload} />}
    </OpsPage>
  );
}
function Body({ r, reload }: { r: View0; reload: () => void }) {
  const id = r.id, placed = r.photo_list.filter((p) => p.lat !== null && p.lng !== null), over = (r.doors_done ?? 0) - r.doors_planned;
  const early = ['unassigned', 'offered', 'accepted'].includes(r.status), open = early || r.status === 'started' || r.status === 'sent_back';
  const warn = [over > 0 ? `${over.toLocaleString('en-CA')} more doors than planned.` : '', r.other_drop ? 'A drop typed by hand for the same run and day is on this distributor\'s page. Check that these doors are not paid twice.' : '',
    r.photo_list.some((p) => p.seen_before) ? 'A photo here was also sent on another route.' : '', placed.length === 0 ? 'No photo has a place: the phone did not allow it.' : ''].filter(Boolean);
  return (
    <View style={{ gap: space.m }}>
      <Panel title={r.distributor ?? 'Nobody has it yet'}>
        {r.started_at ? <P quiet>{`Started ${when(r.started_at)}${r.finished_at ? `, finished ${when(r.finished_at)}` : ''}`}</P> : null}
        {r.start_lat !== null && r.start_lng !== null ? <Button kind="quiet" title="Where it started" onPress={() => openOutside(spot(r.start_lat!, r.start_lng!))} /> : null}
        <Button kind="quiet" title="Routes of this run" onPress={() => go(`/staff/routes?run=${r.run_id}`)} />
      </Panel>
      {r.status === 'finished' || r.status === 'approved' ? (
        <Panel title={r.status === 'finished' ? 'Check this route' : 'Confirmed'}>
          <P>{`${(r.doors_done ?? 0).toLocaleString('en-CA')} doors of ${r.doors_planned.toLocaleString('en-CA')} planned, ${r.photo_list.length} photos (${placed.length} with a place).${r.drop ? ` ${dollarsCents(r.drop.amount_cents)} at ${dollarsCents(r.drop.rate_per_1000_cents)} per 1,000.` : ''}`}</P>
          {r.finish_note ? <P>{`${r.distributor}: ${r.finish_note}`}</P> : null}
          {warn.map((w) => <Note key={w} kind="warn">{w}</Note>)}
          {r.status === 'finished' ? <ActButton kind="primary" label="Confirm the route" name="route_review" p={{ id, what: 'confirm' }} confirm="This confirms the doors and the drop on the distributor's pay statement." onDone={reload} /> : null}
          <ActForm title="Send it back" action="route_review" extra={{ id, what: 'back' }} fields={[{ name: 'reason', label: 'What is missing? The distributor reads this.', kind: 'textarea', required: true, max: 500 }]} onDone={reload} />
        </Panel>) : null}
      <Panel title={`Photos: ${r.photo_list.length}, ${r.photos_needed} needed`}>
        {r.photo_list.length === 0 ? <P quiet>No photos yet. They show here as the distributor sends them.</P> : (
          <>
            <P quiet>The advertiser sees only the photos you pick. Nothing is blurred: do not pick one where a house number, a face or a licence plate can be read.</P>
            <Photos list={r.photo_list} reload={reload} />
          </>)}
      </Panel>
      {placed.length ? <Panel title="Where the photos were taken"><Dots points={scatter(placed.map((p) => [p.lat!, p.lng!]))} label={`${placed.length} photos with a place`} /><P quiet>Each dot is a photo. North is up.</P></Panel> : null}
      {r.problem_list.length ? <Panel title="Notes from the street">{r.problem_list.map((p, i) => (
        <View key={i}><Line sub={when(p.at)}>{`${PROBLEM[p.kind] ?? p.kind}${p.note ? `: ${p.note}` : ''}`}</Line>{p.lat !== null && p.lng !== null ? <Button kind="quiet" title="Open the place" onPress={() => openOutside(spot(p.lat!, p.lng!))} /> : null}</View>))}</Panel> : null}
      {early ? (
        <Panel title="Who has it">
          <P quiet>They get an email and accept or decline on their page.</P>
          <ActForm title={r.distributor_id ? 'Change who has it' : 'Offer the route'} send={r.distributor_id ? 'Change' : 'Offer the route'} action="route_save" extra={{ id }} initial={{ distributor_id: r.distributor_id ?? '' }} fields={[{ name: 'distributor_id', label: 'Distributor', kind: 'select', options: personOptions(r.distributors) }]} onDone={reload} />
        </Panel>) : null}
      {open ? (
        <Panel title="Edit">
          <ActForm title="Edit the route" send="Save the route" action="route_save" extra={{ id }} fields={ROUTE_FIELDS} onDone={reload}
            initial={{ name: r.name, hood: r.hood, doors_planned: String(r.doors_planned), due_from: r.due_from, due_to: r.due_to, streets: r.streets ?? '', instructions: r.instructions ?? '' }} />
          <RouteMap id={id} type={r.map} reload={reload} />
          <ActButton label="Cancel the route" name="route_cancel" p={{ id }} confirm="The distributor is told when the route was offered to one." onDone={reload} />
        </Panel>) : null}
      <Panel title="What happened">{r.events.length === 0 ? <P quiet>Nothing yet.</P> : r.events.map((e, i) => <Line key={i} sub={when(e.at)}>{`${EVENT[e.kind] ?? e.kind} by ${e.who}${e.note ? `: ${e.note}` : ''}`}</Line>)}</Panel>
    </View>
  );
}
function Photos({ list, reload }: { list: Shot[]; reload: () => void }) {
  const { c } = useTheme(), { columns } = useWide();
  const [h, setH] = useState<Record<string, string> | null>(null), [bad, setBad] = useState<string | null>(null);
  useEffect(() => { headers().then(setH); }, []);
  return (
    <View style={{ gap: space.m }}>
      {bad ? <Note kind="bad">{bad}</Note> : null}
      <Tiles n={columns === 1 ? 2 : 3}>{list.map((p) => (
        <View key={p.id} style={{ gap: space.xs }}>
          <Pressy label={`Photo taken ${when(p.taken_at).replace(/\.$/, '')}. Open it.`} onPress={async () => setBad(await openStaffFile(FILES.routePhoto(p.id), 'route-photo.jpg'))}>
            {h ? <Image source={staffSource(FILES.routePhoto(p.id, true), h)} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: radius.inner, backgroundColor: c.surface, borderWidth: p.shared ? 3 : 0, borderColor: c.ink }} /> : null}
          </Pressy>
          <P quiet>{`${when(p.taken_at)}${p.lat === null ? ', no place' : p.accuracy_m !== null ? `, within ${p.accuracy_m} m` : ''}${p.picked ? ', from the gallery' : ''}${p.seen_before ? '. Also on another route' : ''}`}</P>
          {p.lat !== null && p.lng !== null ? <Button kind="quiet" title="Open the place" onPress={() => openOutside(spot(p.lat!, p.lng!))} /> : null}
          <ActButton label={p.shared ? 'Shown: hide it' : 'Show to advertisers'} name="route_photo_share" p={{ id: p.id, on: p.shared ? 'false' : 'true' }} onDone={reload} />
        </View>))}</Tiles>
    </View>
  );
}
function RouteMap({ id, type, reload }: { id: string; type: string | null; reload: () => void }) {
  const [busy, setBusy] = useState(false), [said, setSaid] = useState<{ ok: boolean; message: string } | null>(null);
  const done = (r: { ok: boolean; message: string }) => { setSaid(r); if (r.ok) { success(); reload(); } };
  return (
    <View style={{ gap: space.s }}>
      {type ? <FileButton label="Open the map" path={FILES.routeMap(id)} filename={`route-map.${type === 'application/pdf' ? 'pdf' : type === 'image/png' ? 'png' : 'jpg'}`} /> : null}
      <P quiet>{type ? 'A new file replaces the map.' : 'Add a map: PNG, JPEG or PDF.'}</P>
      <FilePicks group={`route-map:${id}`} sender="routeMap" args={{ id }} mb={15} most={1} check={mapProblem} done="Map saved." onDone={() => { setSaid(null); reload(); }} />
      {type ? <Button kind="quiet" title="Take the map off" busy={busy} onPress={async () => { uploads.clear(`route-map:${id}`); setBusy(true); done(await uploadFile('/staff/ops/route-map', { id, remove: '1' }, null, 'Map taken off.')); setBusy(false); }} /> : null}
      {said ? <Said ok={said.ok}>{said.message}</Said> : null}
    </View>
  );
}
