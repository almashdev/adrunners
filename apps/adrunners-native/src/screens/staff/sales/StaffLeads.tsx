import { Linking, Text, View } from 'react-native';
import { go } from '../../../nav';
import { Button, Card, Note, P, Pair, useTheme } from '../../../ui';
import { space, type } from '../../../theme';
import type { RouteProps } from '../../registry';
import { StaffDetail } from '../StaffDetail';
import { StaffGate } from '../StaffGate';
import { StaffList } from '../StaffList';
import { staffApi } from '../session';
import { PhoneShow } from '../PhoneShow';
import { phoneHidden, phoneShown, STATUS_WORD, when } from '../words';
import { LEAD_KIND, queryOf } from './sales';
import { salesApi } from './salesSession';
import { ActButton, useRead } from './shared';
import { CallFirst, type CallFirstState } from './CallFirst';
import { ActForm, EmailForm } from '../ops/parts';
import { useState } from 'react';
import { CALL_TAPS, nextLine } from '@almash/kit/leads';

interface Lead { is_test?: boolean; offered?: { name: string; until: string; mine: boolean } | null; keep_until?: string | null; wants?: string | null; follow_up_at?: string | null; areas?: Array<{ slug: string; name: string }> | null; source_label?: string | null; repeat_of?: string | null; repeat_of_name?: string | null; id: string; created_at: string; status: string; kind: string; name: string | null; business_name: string | null; email: string | null; phone: string | null; message: string | null; path: string | null; owner: string | null; owner_id: string | null; booking_id: string | null; next: string[]; heat?: number; why?: string[]; heat_word?: string; no_call?: boolean; call_first?: CallFirstState | null }

/** Leads: one list for every form on the site, hottest first with the reason. Open one to take it, move it on, merge a repeat, call, text or email. */
export function StaffLeads({ path }: RouteProps) {
  const q = queryOf(path), id = q.id ?? q.lead; // an alert names its lead with ?lead=
  return (
    <StaffGate path="/staff/leads">{(me) => (id ? <LeadDetail id={id} role={me.role} /> : (
    <StaffList<Lead> title="Leads" sub="Hottest first, with the reason. A lead without an owner is open to anyone in Sales."
      load={() => staffApi.read<Lead[]>('leads')} rowKey={(l) => l.id} keepOrder topics={['leads']}
      row={(l) => ({ title: l.business_name ?? l.name ?? l.email ?? phoneShown(l.phone) ?? 'Lead', detail: [l.is_test ? 'Test' : null, l.heat_word ? `${l.heat_word}: ${(l.why ?? []).join(', ') || 'no sign yet'}` : null, l.business_name ? l.name : null, LEAD_KIND[l.kind] ?? l.kind, l.owner ? `Owner: ${l.owner}` : l.offered ? (l.offered.mine ? 'Yours first' : `Offered to ${l.offered.name}`) : 'No owner'].filter(Boolean).join(', '), trailing: when(l.created_at), status: l.status })}
      filters={[{ id: 'new', label: STATUS_WORD.new!, test: (l) => l.status === 'new' }, { id: 'open', label: 'No owner', test: (l) => !l.owner_id }, { id: 'contacted', label: STATUS_WORD.contacted!, test: (l) => l.status === 'contacted' }, { id: 'spam', label: STATUS_WORD.spam!, test: (l) => l.status === 'spam' }]}
      onOpen={(l) => go(`/staff/leads?id=${l.id}`)} empty={{ title: 'No leads yet', body: 'Every form on the site lands here.' }} />))}
    </StaffGate>
  );
}

function LeadDetail({ id, role }: { id: string; role: string }) {
  const finance = role === 'finance';   // reads here
  const { c } = useTheme();
  const { data, err, reload } = useRead<Lead[]>('leads', {}, ['leads']);
  const calls = useRead<{ line: string }>('calls');
  const [said, setSaid] = useState<string | null>(null);
  const l = data?.find((x) => x.id === id);
  if (!data) return <StaffDetail title="Lead" sections={[]}>{err ? <Note kind="bad">{err}</Note> : null}</StaffDetail>;
  if (!l) return <StaffDetail title="Lead" sections={[]}><P>This lead is no longer in the list.</P><Button kind="quiet" title="Back to leads" onPress={() => go('/staff/leads')} /></StaffDetail>;
  const line = calls.data?.line, theirs = role === 'sales' && !!l.offered && !l.offered.mine, mine = (role === 'sales' || role === 'admin') && !theirs, first = mine && l.email ? l.call_first : null;   // the call comes before the email
  const live = ['new', 'contacted'].includes(l.status);
  async function call() {
    setSaid(null);
    const r = await salesApi.call('lead', l!.id);
    if (r.ok) Linking.openURL(r.data.url).catch(() => setSaid('The phone did not open. Try again.')); else setSaid(r.error);
  }
  return (
    <StaffDetail kind="Lead" title={l.name ?? phoneShown(l.phone) ?? 'Lead'} sub={l.business_name ?? undefined} status={l.status} onChanged={reload}
      sections={[
        { title: 'Reach them', rows: [['Email', l.email], ['Phone', phoneShown(l.phone)]] },
        { title: 'The lead', rows: [['From', l.wants === 'deliver' ? 'Wants to deliver for us' : LEAD_KIND[l.kind] ?? l.kind], ['Page', l.source_label ?? l.path], ['Sent', when(l.created_at)], ['How warm', l.heat_word ? `${l.heat_word}${l.why?.length ? `: ${l.why.join(', ')}` : ''}` : null], ['Next', nextLine(l)], ['Owner', l.owner ?? 'No owner'], ['Message', l.message]] }
      ]}
      actions={[
        ...(l.owner || finance || first || theirs ? [] : [{ label: 'Take it', name: 'lead_take', p: { id: l.id }, kind: 'primary' as const }]),
        ...(l.email && !theirs && ['new', 'contacted'].includes(l.status) && (role === 'admin' || role === (l.wants === 'deliver' ? 'ops' : 'sales')) ? [{ label: 'Email the link to book a call', name: 'call_link_send', p: { id: l.id } }] : []),
        ...(l.phone && live && mine && !l.no_call && !first ? CALL_TAPS.map((t) => ({ group: 'How did the call go?', label: t.label, name: 'lead_outcome', p: { id: l.id, result: t.result, again: t.again, lost_why: t.lost_why } })) : []),
        ...(l.phone && live && mine && !first ? [{ group: l.no_call ? 'Calls' : 'How did the call go?', label: l.no_call ? 'They may be called again' : 'They asked us not to call', name: 'lead_no_call', p: { id: l.id, on: !l.no_call } }] : []),
        ...(finance || theirs ? [] : l.next).map((to) => ({ group: 'Move the lead to', label: to === 'new' ? 'Not spam' : STATUS_WORD[to] ?? to, name: 'lead_status', p: { id: l.id, to } }))
      ]}>
      {l.is_test ? <Note kind="warn">A test: it counts nowhere and alerts nobody.</Note> : null}
      {l.offered ? <P>{l.offered.mine ? `Until ${when(l.offered.until)} you have this lead first: you know this advertiser.` : `Until ${when(l.offered.until)} this lead is offered to ${l.offered.name}, who knows this advertiser. Then it opens to everybody in Sales.`}</P> : null}
      {l.keep_until && l.owner ? <P quiet>{`${l.owner} has it until ${when(l.keep_until)} and keeps it once something is done. If not, it opens to everybody again.`}</P> : null}
      {l.kind === 'unfinished' && l.next.length ? <P>They left their contact in a form and did not send it. Reach out once: say who you are, ask if something was unclear, and offer to finish it with them.</P> : null}
      {l.repeat_of ? (
        <View style={{ gap: space.s }}>
          <Text style={{ color: c.warn, fontSize: type.body, fontWeight: '600' }}>Repeat of {l.repeat_of_name ?? 'an open lead'}</Text>
          {finance ? null : <ActButton label="Merge" name="lead_merge" p={{ id: l.id }} onDone={reload} />}
        </View>) : null}
      {first ? <Card><CallFirst s={first} onDone={reload} /></Card> : null}
      {l.no_call ? <Note kind="warn">They asked us not to call. Write to them instead.</Note> : null}
      <PhoneShow phone={l.phone} kind="lead" id={l.id} />
      <Pair>
      {l.email && !first && !mine && !theirs ? <Button kind="quiet" icon="mail" title="Email" onPress={() => Linking.openURL(`mailto:${l.email}`)} /> : null}
      {l.phone && l.owner_id && !l.no_call && !first ? <Button kind="quiet" icon="phone" title="Call" onPress={call} /> : null}
      {l.phone && !phoneHidden(l.phone) && line && !finance ? <Button kind="quiet" icon="message-circle" title="Text" onPress={() => go(`/staff/phone?to=${encodeURIComponent(l.phone!)}`)} /> : null}
      </Pair>
      {l.email && !first && mine ? <EmailForm to={l.email} id={l.id} onDone={reload} /> : null}
      {!l.email && ['new', 'contacted'].includes(l.status) && mine ? (
        <ActForm title="Their email address" action="lead_email_add" extra={{ id: l.id }} send="Save email address" onDone={reload}
          fields={[{ name: 'email', label: 'Their email address', kind: 'email', required: true, hint: 'They called and left none? Ask for it. The quote goes there.' }]} />) : null}
      {l.wants === 'deliver' && ['new', 'contacted'].includes(l.status) && (role === 'ops' || role === 'admin') ? (
        <View style={{ gap: space.s }}>
          <ActButton label="Accept as a distributor" name="lead_deliver" kind="primary" p={{ id: l.id, what: 'accept' }} onDone={reload} />
          <ActButton label="They want to buy: give to Sales" name="lead_deliver" p={{ id: l.id, what: 'customer' }} onDone={reload} />
          <ActForm title="Say no" action="lead_deliver" extra={{ id: l.id, what: 'decline' }} send="Decline and tell them" onDone={reload} fields={[{ name: 'reason', label: 'Reason (they read this, you can leave it empty)', max: 500 }]} />
        </View>) : null}
      {l.areas && !l.wants && mine ? (
        <ActForm title="Make an offer" action="lead_request" extra={{ id: l.id }} send="Start the request" onDone={reload}
          fields={[{ name: 'area', label: 'Area', kind: 'select', required: true, hint: 'This makes a slot request from the lead. Open it to pick the run and send the quote. Nothing is sent to them yet.', options: l.areas.map((a) => ({ value: a.slug, label: a.name })) }]} />) : null}
      {role === 'admin' && (l.is_test || ['new', 'contacted', 'spam'].includes(l.status)) ? <ActButton label={l.is_test ? 'This is real: count it again' : 'Mark as a test'} name="test_mark" p={{ kind: 'lead', id: l.id, on: String(!l.is_test) }} onDone={reload} /> : null}
      {l.booking_id ? <Button kind="quiet" title="Open the request" onPress={() => go(`/staff/bookings/${l.booking_id}`)} /> : null}
      {said ? <Note kind="bad">{said}</Note> : null}
    </StaffDetail>
  );
}
