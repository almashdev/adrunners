import { go } from '../../../nav';
import { useState } from 'react';
import { View } from 'react-native';
import { Badge, Button, Empty, Field, Fold, Group, H3, Note, P, Row, Small, SwitchRow, success, type IconName } from '../../../ui';
import { space } from '../../../theme';
import { SaidNote, type Said } from '../SaidNote';
import { staffApi } from '../session';
import { StaffGate } from '../StaffGate';
import { batchText, UNANSWERED_WHAT, sortUnanswered, waitWords, type BatchRow } from './sales';
import { Page, useRead } from './shared';

interface Waiting { kind: 'lead' | 'text' | 'missed_call' | 'chat'; id: string; name: string; preview: string | null; waiting_since: string; minutes: number; late: boolean; url: string }

const ICON: Record<Waiting['kind'], IconName> = { lead: 'user-plus', text: 'message-circle', missed_call: 'phone', chat: 'message-circle' };
/** Every lead with no contact yet, every text with no reply and every missed call not called back, longest wait first. */
export function StaffUnanswered() {
  return <StaffGate path="/staff/unanswered">{() => <Body />}</StaffGate>;
}
function Body() {
  const { data, err, busy, reload } = useRead<{ rows: Waiting[]; late_after_minutes: number }>('unanswered', {}, ['leads', 'texts', 'calls', 'messages']);
  const batch = useRead<BatchRow[]>('answer_batch', {}, ['leads', 'texts', 'calls', 'messages']);
  const rows = data ? sortUnanswered(data.rows) : [];
  const late = rows.filter((r) => r.late).length;
  return (
    <Page title="Unanswered" sub={data ? `A text or call is late after ${data.late_after_minutes} minutes. Chats and missed calls come first.` : undefined} busy={busy} onRefresh={reload} err={err} loaded={!!data}>
      {batch.data?.some((r) => !r.skip) ? <Fold title="Answer several at once" icon="mail"><BatchAnswer rows={batch.data} onDone={() => { reload(); batch.reload(); }} /></Fold> : null}
      {rows.length === 0 ? <Empty icon="circle-check" title="Everyone has an answer." /> : (
        <Group title={`${rows.length} waiting${late ? `, ${late} late` : ''}`}>{rows.map((r, i) => (
          <Row key={`${r.kind}-${r.id}`} icon={ICON[r.kind]} title={r.name} detail={[UNANSWERED_WHAT[r.kind], r.preview].filter(Boolean).join(': ')} badge={<Badge kind={r.late ? 'bad' : 'quiet'}>{`${waitWords(r.minutes)}${r.late ? ', late' : ''}`}</Badge>} last={i === rows.length - 1} onPress={() => go(r.url)} />))}</Group>)}
    </Page>
  );
}

/** One answer to several people who wait, as on the site: first who gets what, word for word, then the button that sends it. */
function BatchAnswer({ rows, onDone }: { rows: BatchRow[]; onDone: () => void }) {
  const [subject, setSubject] = useState('Your message to AdRunners'), [body, setBody] = useState('');
  const [shown, setShown] = useState(false), [off, setOff] = useState<string[]>([]), [busy, setBusy] = useState(false), [said, setSaid] = useState<Said | null>(null);
  const may = rows.filter((r) => !r.skip), out = rows.filter((r) => r.skip), to = may.filter((r) => !off.includes(r.key)).slice(0, 50);
  const long = to.some((r) => r.channel === 'text' && batchText(body.trim(), r.first).length > 500);
  const missing = [body.trim().length < 2 && 'a message', to.some((r) => r.channel === 'email') && !subject.trim() && 'a subject'].filter(Boolean).join(' and ');
  async function send() {
    setBusy(true); setSaid(null);
    const r = await staffApi.act('answer_batch', { subject, body, keys: to.map((x) => x.key).join(',') });
    setBusy(false);
    if (r.ok) { success(); setSaid({ ok: true, m: r.data.message }); setBody(''); setShown(false); setOff([]); onDone(); } else setSaid({ ok: false, m: r.error });
  }
  return (
    <View style={{ gap: space.m }}>
      <Small>{`${may.length} of ${rows.length} can get it. Write {name} where the first name goes. Each message is signed with your first name, and leads go out as an email, texts and missed calls as a text.`}</Small>
      <Field label="Subject (emails only)" value={subject} onChangeText={setSubject} maxLength={200} />
      <Field label="Message" value={body} onChangeText={setBody} multiline maxLength={2000} placeholder="Hi {name}, thanks for your message." />
      {missing ? <Small>{`Write ${missing} first.`}</Small> : null}
      {!shown ? <Button kind="quiet" title="Show who gets what" disabled={!!missing} onPress={() => { setShown(true); setSaid(null); }} /> : <>
        <H3>Who gets what</H3>
        {may.map((r) => { const on = to.includes(r); return (
          <View key={r.key} style={{ gap: space.xs }}>
            <SwitchRow label={r.name} detail={`${r.channel === 'email' ? 'Email' : 'Text'} to ${r.to}`} value={on} onChange={() => setOff(on ? [...off, r.key] : off.filter((k) => k !== r.key))} />
            {on ? <P>{`${r.channel === 'email' ? `${batchText(subject.trim(), r.first)}\n` : ''}${batchText(body.trim(), r.first)}`}</P> : null}
          </View>); })}
        {out.length ? <Fold title={`Left out (${out.length})`}>{out.map((r) => <P key={r.key}>{`${r.name}: ${r.skip}`}</P>)}</Fold> : null}
        {may.length > 50 ? <Small>50 people at most in one go. Send, then do the rest.</Small> : null}
        {long ? <Note kind="bad">A text is 500 characters at most. Write less, or take out the people who get a text.</Note> : null}
        {to.length ? null : <Small>Pick at least one person.</Small>}
        <Button title={`Send to ${to.length} ${to.length === 1 ? 'person' : 'people'}`} busy={busy} disabled={!to.length || !!missing || long} onPress={send} />
        <Button kind="quiet" title="Back" disabled={busy} onPress={() => setShown(false)} />
      </>}
      {said ? <SaidNote said={said} /> : null}
    </View>
  );
}
