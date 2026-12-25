import { Linking, Text, View } from 'react-native';
import { go } from '../../../nav';
import { Button, Note, P, Pair, useTheme } from '../../../ui';
import { space, type } from '../../../theme';
import type { RouteProps } from '../../registry';
import { StaffDetail } from '../StaffDetail';
import { StaffGate } from '../StaffGate';
import { StaffList } from '../StaffList';
import { staffApi } from '../session';
import { STATUS_WORD, when } from '../words';
import { LEAD_KIND, queryOf } from './sales';
import { salesApi } from './salesSession';
import { ActButton, useRead } from './shared';
import { useState } from 'react';

interface Lead { source_label?: string | null; repeat_of?: string | null; repeat_of_name?: string | null; id: string; created_at: string; status: string; kind: string; name: string | null; business_name: string | null; email: string | null; phone: string | null; message: string | null; path: string | null; owner: string | null; owner_id: string | null; booking_id: string | null; next: string[]; heat?: number; why?: string[]; heat_word?: string }

/** Leads: one list for every form on the site, hottest first with the reason. Open one to take it, move it on, merge a repeat, call, text or email. */
export function StaffLeads({ path }: RouteProps) {
  const id = queryOf(path).id;
  return (
    <StaffGate path="/staff/leads">{(me) => (id ? <LeadDetail id={id} role={me.role} /> : (
    <StaffList<Lead> title="Leads" sub="Hottest first, with the reason. A lead without an owner is open to anyone in Sales."
      load={() => staffApi.read<Lead[]>('leads')} rowKey={(l) => l.id} keepOrder topics={['leads']}
      row={(l) => ({ title: l.business_name ?? l.name ?? l.email ?? 'Lead', detail: [l.heat_word ? `${l.heat_word}: ${(l.why ?? []).join(', ') || 'no sign yet'}` : null, l.business_name ? l.name : null, LEAD_KIND[l.kind] ?? l.kind, l.owner ? `Owner: ${l.owner}` : 'No owner'].filter(Boolean).join(', '), trailing: when(l.created_at), status: l.status })}
      filters={[{ id: 'new', label: STATUS_WORD.new!, test: (l) => l.status === 'new' }, { id: 'open', label: 'No owner', test: (l) => !l.owner_id }, { id: 'contacted', label: STATUS_WORD.contacted!, test: (l) => l.status === 'contacted' }]}
      onOpen={(l) => go(`/staff/leads?id=${l.id}`)} empty={{ title: 'No leads yet', body: 'Every form on the site lands here.' }} />))}
    </StaffGate>
  );
}

function LeadDetail({ id, role }: { id: string; role: string }) {
  const { c } = useTheme();
  const { data, err, reload } = useRead<Lead[]>('leads', {}, ['leads']);
  const calls = useRead<{ line: string }>('calls');
  const [said, setSaid] = useState<string | null>(null);
  const l = data?.find((x) => x.id === id);
  if (!data) return <StaffDetail title="Lead" sections={[]}>{err ? <Note kind="bad">{err}</Note> : null}</StaffDetail>;
  if (!l) return <StaffDetail title="Lead" sections={[]}><P>This lead is no longer in the list.</P><Button kind="quiet" title="Back to leads" onPress={() => go('/staff/leads')} /></StaffDetail>;
  const line = calls.data?.line;
  async function call() {
    setSaid(null);
    const r = await salesApi.call('lead', l!.id);
    if (r.ok) Linking.openURL(r.data.url).catch(() => setSaid('The phone did not open. Try again.')); else setSaid(r.error);
  }
  return (
    <StaffDetail title={l.name ?? 'Lead'} sub={l.business_name ?? undefined} status={l.status} onChanged={reload}
      sections={[
        { title: 'Reach them', rows: [['Email', l.email], ['Phone', l.phone]] },
        { title: 'The lead', rows: [['From', LEAD_KIND[l.kind] ?? l.kind], ['Page', l.source_label ?? l.path], ['Sent', when(l.created_at)], ['How warm', l.heat_word ? `${l.heat_word}${l.why?.length ? `: ${l.why.join(', ')}` : ''}` : null], ['Owner', l.owner ?? 'No owner'], ['Message', l.message]] }
      ]}
      actions={[
        ...(l.owner ? [] : [{ label: 'Take it', name: 'lead_take', p: { id: l.id }, kind: 'primary' as const }]),
        ...l.next.map((to) => ({ label: STATUS_WORD[to] ?? to, name: 'lead_status', p: { id: l.id, to } }))
      ]}>
      {l.repeat_of ? (
        <View style={{ gap: space.s }}>
          <Text style={{ color: c.warn, fontSize: type.body, fontWeight: '600' }}>Repeat of {l.repeat_of_name ?? 'an open lead'}</Text>
          <ActButton label="Merge" name="lead_merge" p={{ id: l.id }} onDone={reload} />
        </View>) : null}
      <Pair>
      {l.email ? <Button kind="quiet" icon="mail" title="Email" onPress={() => Linking.openURL(`mailto:${l.email}`)} /> : null}
      {l.phone && l.owner_id ? <Button kind="quiet" icon="phone" title="Call" onPress={call} /> : null}
      {l.phone && line && role !== 'finance' ? <Button kind="quiet" icon="message-circle" title="Text" onPress={() => go(`/staff/phone?to=${encodeURIComponent(l.phone!)}`)} /> : null}
      </Pair>
      {l.booking_id ? <Button kind="quiet" title="Open the request" onPress={() => go(`/staff/bookings/${l.booking_id}`)} /> : null}
      {said ? <Note kind="bad">{said}</Note> : null}
    </StaffDetail>
  );
}
