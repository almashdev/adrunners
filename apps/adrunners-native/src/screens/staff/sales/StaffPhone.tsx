import { Linking, Text, View } from 'react-native';
import { go } from '../../../nav';
import { Badge, Button, Card, Empty, Group, H2, Note, P, Pair, Row, useTheme } from '../../../ui';
import { space, type } from '../../../theme';
import type { RouteProps } from '../../registry';
import { StaffForm } from '../StaffForm';
import { StaffGate } from '../StaffGate';
import { PhoneShow } from '../PhoneShow';
import { phoneHidden, phoneShown, when } from '../words';
import { BookedCalls } from './BookedCalls';
import { queryOf } from './sales';
import { ActButton, Page, Panel, Small, useCall, useRead } from './shared';
import { salesApi } from './salesSession';

interface Person { known: boolean; name: string | null; business_name: string | null; items: Array<{ kind: string; id: string; label: string; status: string; open: boolean; url: string }> }
interface Thread { id: string; phone: string; last_at: string; unread: number; opted_out: boolean; name: string | null; business_name: string | null; last: { body: string; direction: string } | null; missed: boolean }
interface Event { type: 'text' | 'call'; id: string; at: string; direction: 'in' | 'out'; body?: string; by?: string | null; status?: string; why?: string | null; missed?: boolean; seconds?: number | null }
interface Detail { id: string; phone: string; opted_out: boolean; person: Person; events: Event[]; notes: Array<{ id: string; body: string; at: string; by: string }> }

const normal = (n: string) => { const d = n.replace(/\D/g, ''); return d.length === 10 ? `+1${d}` : d.length === 11 && d.startsWith('1') ? `+${d}` : n.startsWith('+') ? `+${d}` : null; };

/** Texts and calls on the shared line: one thread per phone number, texts signed with your first name, notes, and calls ringing now. */
export function StaffPhone({ path }: RouteProps) {
  const q = queryOf(path);
  return <StaffGate path="/staff/phone">{(me) => <Body thread={q.thread} to={q.to ? normal(q.to) : null} call={q.call} canSend={me.role !== 'finance'} />}</StaffGate>;
}

function Body({ thread, to, call, canSend }: { thread?: string; to: string | null; call?: string; canSend: boolean }) {
  const threads = useRead<Thread[]>('threads', {}, ['texts', 'calls']);
  const line = useRead<{ line: string }>('calls');
  const ringing = useCall(salesApi.calls, ['calls']);
  const known = to ? threads.data?.find((t) => t.phone === to) : undefined;
  const openId = thread && /^[0-9a-f-]{36}$/.test(thread) ? thread : known?.id;
  const lineOn = !!line.data?.line;
  if (openId) return <ThreadView id={openId} canSend={canSend} lineOn={lineOn} />;
  const loaded = !!threads.data && !!line.data;
  return (
    <Page title="Texts and calls" sub={line.data ? (lineOn ? `Shared line ${line.data.line}. Greet callers with your own name.` : 'The shared phone line is not connected yet. Calls and texts appear here once the Almash hub provides the number.') : undefined}
      busy={threads.busy} onRefresh={() => { threads.reload(); ringing.reload(); }} err={threads.err ?? line.err} loaded={loaded}>
      {ringing.data?.calls.length ? ringing.data.calls.map((c) => (
        <Card key={c.id}>
          <H2>{c.live ? 'Ringing now' : c.missed ? 'Missed call' : 'Call'}</H2>
          <P>{c.person.name ?? c.number}</P>
          <Small>{c.person.business_name ? `${c.person.business_name}, ` : ''}{c.say}</Small>
          {c.person.items.slice(0, 3).map((i) => <Row key={i.id} title={i.label} detail={i.status} onPress={() => go(i.url)} />)}
          <Button kind="quiet" title="Open the thread" onPress={() => go(`/staff/phone?thread=${c.thread_id}`)} />
        </Card>)) : null}
      {canSend ? <BookedCalls open={call} /> : null}
      {to && !known ? (
        <Panel title={`New text to ${to}`}>
          {canSend && lineOn ? <StaffForm action="text_send" send="Send text" extra={{ phone: to }} fields={[{ name: 'body', label: 'Text', kind: 'textarea', required: true, max: 600, hint: 'Your first name is added at the end.' }]} onDone={() => go('/staff/phone')} />
            : <P quiet>{lineOn ? 'Finance staff read here.' : 'Texts can be sent once the shared line is connected.'}</P>}
        </Panel>) : null}
      {(threads.data ?? []).length === 0 ? <Empty title="No calls or texts yet." /> : <Group>{(threads.data ?? []).map((t, i, all) => (
        <Row key={t.id} icon={t.missed ? 'phone' : 'message-circle'} title={t.name ?? phoneShown(t.phone) ?? t.phone} detail={[t.missed ? 'Missed call' : null, t.last ? `${t.last.direction === 'out' ? 'You: ' : ''}${t.last.body}` : t.name ? phoneShown(t.phone) : 'Call', when(t.last_at)].filter(Boolean).join(', ')} badge={t.unread > 0 ? <Badge kind="warn">{`${t.unread} unread`}</Badge> : undefined} last={i === all.length - 1} onPress={() => go(`/staff/phone?thread=${t.id}`)} />))}</Group>}
    </Page>
  );
}

function ThreadView({ id, canSend, lineOn }: { id: string; canSend: boolean; lineOn: boolean }) {
  const { c } = useTheme();
  const { data: d, err, busy, reload } = useRead<Detail | null>('thread', { id }, ['texts', 'calls']);
  return (
    <Page title={d?.person.name ?? phoneShown(d?.phone) ?? 'Thread'} busy={busy} onRefresh={reload} err={err} loaded={d !== null}>
      {d ? (
        <>
          <P quiet>{[d.person.business_name, d.person.name ? phoneShown(d.phone) : null].filter(Boolean).join(', ')}{d.opted_out ? ' Opted out of marketing texts (STOP).' : ''}</P>
          <Pair>
            {phoneHidden(d.phone) ? null : <Button icon="phone" title="Call" onPress={() => Linking.openURL(`tel:${d.phone}`)} />}
            <Button kind="quiet" title="All threads" onPress={() => go('/staff/phone')} />
          </Pair>
          <PhoneShow phone={d.phone} kind="thread" id={d.id} />
          {d.person.items.length > 0 ? <Group>{d.person.items.map((i, n, all) => <Row key={i.id} title={i.label} detail={i.kind} trailing={i.status} last={n === all.length - 1} onPress={() => go(i.url)} />)}</Group> : null}
          {!d.person.known ? <P quiet>No AdRunners record has this number yet.</P> : null}
          <Panel title="Conversation">
            {d.events.length === 0 ? <P quiet>Nothing yet.</P> : (
              <View accessibilityRole="list" style={{ gap: space.s }}>
                {d.events.map((e) => e.type === 'call' ? (
                  <Text key={`c${e.id}`} style={{ textAlign: 'center', color: c.text2, fontSize: type.small }}>{e.missed ? 'Missed call' : e.direction === 'in' ? 'Call in' : 'Call out'}{e.seconds ? `, ${Math.ceil(e.seconds / 60)} min` : ''}, {when(e.at)}</Text>
                ) : (
                  <View key={`t${e.id}`} style={{ alignSelf: e.direction === 'out' ? 'flex-end' : 'flex-start', maxWidth: '85%', borderRadius: 14, padding: space.m, backgroundColor: e.direction === 'out' ? c.surface : c.card, borderWidth: 1, borderColor: c.line }}>
                    <Text selectable style={{ color: c.text, fontSize: type.body }}>{e.body}</Text>
                    <Small>{e.direction === 'out' ? `${e.by ?? 'Staff'}, ` : ''}{when(e.at)}{e.status === 'queued' ? ', waiting to send' : e.status === 'failed' || e.status === 'dropped' ? `, not sent${e.why ? `. ${e.why}` : ''}` : ''}</Small>
                  </View>))}
              </View>)}
            {canSend && lineOn ? <StaffForm action="text_send" send="Send text" extra={{ thread: d.id }} fields={[{ name: 'body', label: 'Text', kind: 'textarea', required: true, max: 600, hint: 'Your first name is added at the end.' }]} onDone={reload} />
              : <P quiet>{lineOn ? 'Finance staff read here.' : 'Texts can be sent once the shared line is connected.'}</P>}
            {d.events.some((e) => e.direction === 'in') ? <ActButton label="Mark as read" name="thread_read" p={{ id: d.id }} onDone={reload} /> : null}
          </Panel>
          <Panel title="Notes">
            {canSend ? <StaffForm action="phone_note" send="Add note" extra={{ thread: d.id }} fields={[{ name: 'body', label: 'Note', kind: 'textarea', max: 4000, hint: 'What was said, what is next', required: true }]} onDone={reload} /> : null}
            {d.notes.map((n) => <View key={n.id} style={{ paddingVertical: space.xs }}><Text selectable style={{ color: c.text, fontSize: type.body }}>{n.body}</Text><Small>{n.by}, {when(n.at)}</Small></View>)}
          </Panel>
        </>) : <Note kind="warn">That thread was not found.</Note>}
    </Page>
  );
}
