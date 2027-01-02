import { useState } from 'react';
import { Text, View } from 'react-native';
import { go } from '../../../nav';
import { Button, Card, Empty, Enter, H2, P, useTheme } from '../../../ui';
import { space } from '../../../theme';
import { StaffBadge } from '../StaffBadge';
import { StaffForm } from '../StaffForm';
import { StaffGate } from '../StaffGate';
import { when } from '../words';
import { INCIDENT_KIND, INCIDENT_STAGE } from './sales';
import { Page, Panel, Small, useRead } from './shared';

interface Row { id: string; created_at: string; kind: string; body: string; status: 'open' | 'resolved'; resolution: string | null; run_date: string | null; booking_id: string | null; number: string | null; reporter: string | null; by_advertiser?: boolean; answer?: string | null
  stage: string; told: boolean; distributor_id: string | null; distributor: string | null; distributors: Array<{ id: string; name: string }>; notes: Array<{ id: string; at: string; by: string | null; stage: string; body: string | null; to_advertiser: string | null; to_distributor: string | null }> }

/** Problems on a run or a slot: any staff member records one, Operations and Admin settle it with a note. */
export function StaffIncidents() {
  return <StaffGate path="/staff/incidents">{(me) => <Body canResolve={me.role === 'admin' || me.role === 'ops'} canAdd={me.role !== 'finance'} />}</StaffGate>;
}
function Body({ canResolve, canAdd }: { canResolve: boolean; canAdd: boolean }) {
  const { data, err, busy, reload } = useRead<{ open: number; rows: Row[] }>('incidents', {}, ['runs']);
  const [adding, setAdding] = useState(false);
  const [settling, setSettling] = useState<string | null>(null), [moving, setMoving] = useState<string | null>(null);
  const { c } = useTheme();
  const sub = data ? (data.open ? `${data.open} open. Operations and Admin settle each one with a note.` : 'Nothing is open. Record anything that went wrong on a run.') : undefined;
  return (
    <Page title="Incidents" sub={sub} busy={busy} onRefresh={reload} err={err} loaded={!!data}>
      {canAdd ? (adding ? (
        <Panel title="Record an incident">
          <StaffForm action="incident_add" send="Record" onDone={() => { setAdding(false); reload(); }}
            fields={[{ name: 'kind', label: 'What kind', kind: 'select', options: Object.entries(INCIDENT_KIND).map(([value, label]) => ({ value, label })) },
              { name: 'number', label: 'Request number (optional)', max: 20 }, { name: 'body', label: 'What happened', kind: 'textarea', required: true, max: 4000 }]}
            initial={{ kind: 'other' }} />
          <Button kind="quiet" title="Cancel" onPress={() => setAdding(false)} />
        </Panel>) : <Button title="Record an incident" onPress={() => setAdding(true)} />) : null}
      {data && data.rows.length === 0 ? <Empty title="No incidents recorded." /> : (data?.rows ?? []).map((i, n) => (
        <Enter key={i.id} index={n}>
          <Card>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: space.m }}><H2>{INCIDENT_KIND[i.kind] ?? i.kind}</H2><StaffBadge status={i.status === 'resolved' ? 'done' : i.stage === 'new' ? 'new' : 'waiting'} word={INCIDENT_STAGE[i.stage]} /></View>
            <P>{i.body}</P>
            {i.distributor ? <Small>{`Distributor: ${i.distributor}`}</Small> : null}
            {i.resolution ? <Text style={{ color: c.text2 }}>Settled: {i.resolution}</Text> : null}
            {i.answer ? <Text style={{ color: c.text2 }}>The advertiser read: {i.answer}</Text> : null}
            <Small>{[i.reporter, when(i.created_at)].filter(Boolean).join(', ')}</Small>
            {i.notes.map((x) => <View key={x.id} style={{ gap: 2 }}><Small>{[INCIDENT_STAGE[x.stage], x.by, when(x.at)].filter(Boolean).join(', ')}</Small>
              {([['For the team', x.body], ['To the advertiser', x.to_advertiser], ['To the distributor', x.to_distributor]] as const).map(([k, v]) => (v ? <P key={k}>{`${k}: ${v}`}</P> : null))}</View>)}
            {i.booking_id ? <Button kind="quiet" title={`Open ${i.number}`} onPress={() => go(`/staff/bookings/${i.booking_id}`)} /> : null}
            {i.status === 'open' && canResolve ? (moving === i.id ? (
              <StaffForm action="incident_step" send="Save the update" extra={{ id: i.id }} initial={{ stage: i.stage, distributor_id: i.distributor_id ?? '' }} onDone={() => { setMoving(null); reload(); }}
                fields={[{ name: 'stage', label: 'Where it stands', kind: 'select', options: ['new', 'looking', 'waiting', 'fixing'].map((value) => ({ value, label: INCIDENT_STAGE[value]! })) }, { name: 'note', label: 'Note for the team only', kind: 'textarea', max: 2000 },
                  ...(i.booking_id ? [{ name: 'tell_advertiser', label: 'What the advertiser reads (empty: nobody is told)', kind: 'textarea' as const, max: 1000 }] : []),
                  ...(i.distributors.length ? [{ name: 'distributor_id', label: 'Distributor it concerns', kind: 'select' as const, options: [{ value: '', label: 'Nobody' }, ...i.distributors.map((d) => ({ value: d.id, label: d.name }))] }, { name: 'tell_distributor', label: 'What the distributor reads (empty: nobody is told)', kind: 'textarea' as const, max: 1000 }] : [])]} />
            ) : <Button kind="quiet" title="Add an update" onPress={() => setMoving(i.id)} />) : null}
            {i.status === 'open' && canResolve ? (settling === i.id ? (
              <StaffForm action="incident_resolve" send="Settle" extra={{ id: i.id }} fields={[{ name: 'resolution', label: i.told ? 'Note for the team' : 'How it was settled', max: 2000 }, ...(i.told ? [{ name: 'answer', label: 'What the advertiser reads', kind: 'textarea' as const, required: true, max: 1000 }] : [])]} onDone={() => { setSettling(null); reload(); }} />
            ) : <Button kind="quiet" title="Settle" onPress={() => setSettling(i.id)} />) : null}
          </Card>
        </Enter>))}
    </Page>
  );
}
