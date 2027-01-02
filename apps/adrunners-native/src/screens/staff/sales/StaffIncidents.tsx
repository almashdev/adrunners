import { useState } from 'react';
import { Text, View } from 'react-native';
import { go } from '../../../nav';
import { Button, Card, Empty, Enter, H2, P, useTheme } from '../../../ui';
import { space } from '../../../theme';
import { StaffBadge } from '../StaffBadge';
import { StaffForm } from '../StaffForm';
import { StaffGate } from '../StaffGate';
import { when } from '../words';
import { INCIDENT_KIND } from './sales';
import { Page, Panel, Small, useRead } from './shared';

interface Row { id: string; created_at: string; kind: string; body: string; status: 'open' | 'resolved'; resolution: string | null; run_date: string | null; booking_id: string | null; number: string | null; reporter: string | null; by_advertiser?: boolean; answer?: string | null }

/** Problems on a run or a slot: any staff member records one, Operations and Admin settle it with a note. */
export function StaffIncidents() {
  return <StaffGate path="/staff/incidents">{(me) => <Body canResolve={me.role === 'admin' || me.role === 'ops'} canAdd={me.role !== 'finance'} />}</StaffGate>;
}
function Body({ canResolve, canAdd }: { canResolve: boolean; canAdd: boolean }) {
  const { data, err, busy, reload } = useRead<{ open: number; rows: Row[] }>('incidents', {}, ['runs']);
  const [adding, setAdding] = useState(false);
  const [settling, setSettling] = useState<string | null>(null);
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
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: space.m }}><H2>{INCIDENT_KIND[i.kind] ?? i.kind}</H2><StaffBadge status={i.status === 'resolved' ? 'done' : 'new'} /></View>
            <P>{i.body}</P>
            {i.resolution ? <Text style={{ color: c.text2 }}>Settled: {i.resolution}</Text> : null}
            {i.answer ? <Text style={{ color: c.text2 }}>The advertiser read: {i.answer}</Text> : null}
            <Small>{[i.reporter, when(i.created_at)].filter(Boolean).join(', ')}</Small>
            {i.booking_id ? <Button kind="quiet" title={`Open ${i.number}`} onPress={() => go(`/staff/bookings/${i.booking_id}`)} /> : null}
            {i.status === 'open' && canResolve ? (settling === i.id ? (
              <StaffForm action="incident_resolve" send="Settle" extra={{ id: i.id }} fields={[{ name: 'resolution', label: i.by_advertiser ? 'Note for the team' : 'How it was settled', max: 2000 }, ...(i.by_advertiser ? [{ name: 'answer', label: 'What the advertiser reads', kind: 'textarea' as const, required: true, max: 1000 }] : [])]} onDone={() => { setSettling(null); reload(); }} />
            ) : <Button kind="quiet" title="Settle" onPress={() => setSettling(i.id)} />) : null}
          </Card>
        </Enter>))}
    </Page>
  );
}
