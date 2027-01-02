import { useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { CHANNEL_WORD, INBOX_EMPTY, answerSubject, at, newestShown, waitFor, wayFirst, wayNow, type Channel, type InboxLine, type InboxList, type InboxThread, type InboxWay } from '@almash/kit/inbox';
import { go } from '../../../nav';
import { Badge, Button, Card, Empty, Failed, Field, Fold, Group, H1, NothingOpen, Note, P, Pair, Panes, Picks, Row, Screen, SearchField, Sheet, Skeleton, success, TodayHead, usePanes, useTheme } from '../../../ui';
import { space, tint, type } from '../../../theme';
import type { RouteProps } from '../../registry';
import { StaffGate } from '../StaffGate';
import { ask, useAsk, useSettled } from './inboxParts';
import { queryOf } from './sales';
import { Small } from './shared';

type Tab = 'waiting' | 'mine' | 'all';
type Act = (name: string, body: Record<string, unknown>) => Promise<boolean>;
const word = (c: Channel) => CHANNEL_WORD[c] ?? c;

/** Inbox: chats, emails, texts, calls and contact forms, one conversation a person, who waits first. An alert opens its own with ?c=. */
export function StaffInbox({ path }: RouteProps) {
  const c = queryOf(path).c ?? null;
  return <StaffGate path="/staff/inbox">{() => <Desk key={c} start={c} />}</StaffGate>;
}

function Desk({ start }: { start: string | null }) {
  const [sel, setSel] = useState(start), [tab, setTab] = useState<Tab>('waiting'), [q, setQ] = useState(''), [from, setFrom] = useState(0);
  const find = useSettled(q.trim()), two = usePanes();
  const s = useAsk<InboxList>({ what: 'list', tab, from, ...(find ? { q: find } : {}) }, 10_000), d = s.data;
  const list = (
    <Screen onRefresh={s.reload}>
      <TodayHead record title="Inbox" lead="Every channel in one list. Who waits longest comes first." />
      <Picks label="Which conversations" value={tab} onChange={(id) => { setTab(id); setFrom(0); }} options={[{ id: 'waiting', label: d?.counts.waiting ? `Waiting ${d.counts.waiting}` : 'Waiting' }, { id: 'mine', label: d?.counts.mine ? `Mine ${d.counts.mine}` : 'Mine' }, { id: 'all', label: 'All' }]} />
      <SearchField label="Find a conversation" value={q} onChange={(v) => { setQ(v); setFrom(0); }} />
      {s.err && d ? <Note kind="bad">{s.err}</Note> : null}
      {!d ? s.err ? <Failed text={s.err} onRetry={s.reload} /> : <Skeleton rows={6} /> : d.rows.length === 0 ? <Empty title={find ? 'No conversation has that.' : INBOX_EMPTY[tab]} /> : (
        <Group>{d.rows.map((r, i, all) => (
          <Row key={r.c} title={r.name ?? 'Visitor'} last={i === all.length - 1} onPress={() => (two ? setSel(r.c) : go(`/staff/inbox?c=${encodeURIComponent(r.c)}`))} trailing={r.waits ? undefined : at(r.at)}
            badge={r.waits ? <Badge kind="warn">{`Waits ${waitFor(r.since)}`}</Badge> : r.unread ? <Badge kind="quiet">New</Badge> : undefined}
            detail={`${[r.channels.map(word).join(', '), r.with, r.guess && `may be ${r.guess}`].filter(Boolean).join(', ')}\n${r.ours ? 'You: ' : ''}${r.words}`} />))}</Group>)}
      {d && (from > 0 || d.more) ? <Pair>{[from > 0 ? <Button key="n" kind="quiet" title="Newer" onPress={() => setFrom(Math.max(0, from - 50))} /> : null, d.more ? <Button key="o" kind="quiet" title="Older" onPress={() => setFrom(from + 50)} /> : null]}</Pair> : null}
    </Screen>);
  const thread = sel ? <Thread key={sel} c={sel} back={two ? null : () => { setSel(null); void s.reload(); }} moved={(c) => { setSel(c); void s.reload(); }} changed={s.reload} />
    : <NothingOpen icon="mail" title="No conversation open" body="Pick one from the list to read and answer it here." />;
  return <Panes open={!!sel} list={list} detail={thread} />;
}

/** One person: what was written on every channel, and the answer, which goes back the way they wrote. */
function Thread({ c, back, moved, changed }: { c: string; back: (() => void) | null; moved: (c: string) => void; changed: () => unknown }) {
  const s = useAsk<InboxThread & { can_take?: boolean; can_done?: boolean }>({ what: 'thread', c }, 5_000), t = s.data;
  const [all, setAll] = useState(false), [bad, setBad] = useState(''), [busy, setBusy] = useState(''), [link, setLink] = useState(false);
  const act: Act = async (name, body) => {
    setBad(''); setBusy(name);
    const r = await ask<{ c?: string }>(body);
    setBusy('');
    if (!r.ok) { setBad(r.error); return false; }
    success();
    if (r.data.c && r.data.c !== c) moved(r.data.c); else { await s.reload(); void changed(); }   // linking changes the address of the conversation
    return true;
  };
  const top = back ? <View style={{ flexDirection: 'row' }}><Button kind="ghost" small icon="chevron-left" title="All conversations" onPress={back} /></View> : null;
  if (!t) return <Screen>{top}{s.err ? <Failed text={s.err} onRetry={s.reload} /> : <Skeleton rows={5} />}</Screen>;
  const shown = all ? t.lines : t.lines.slice(-6), joined = t.parts.filter((p) => p.link), records = (t.card?.records ?? []).filter((r) => r.url !== t.card?.url);
  return (
    <Screen onRefresh={s.reload}>
      {top}
      <H1>{t.name ?? 'Visitor'}</H1>
      {t.waits || t.with ? <View style={{ flexDirection: 'row', gap: space.s }}>{t.waits ? <Badge kind="warn">{`Waits ${waitFor(t.since)}`}</Badge> : null}{t.with ? <Badge kind="quiet">{`With ${t.with}`}</Badge> : null}</View> : null}
      {t.card?.url || records.length ? <Group>{[
        ...(t.card?.url ? [{ label: t.card.label, status: [t.email, t.phone].filter(Boolean).join(', '), url: t.card.url }] : []), ...records
      ].map((r, i, rows) => <Row key={r.label + i} title={r.label} detail={r.status || undefined} last={i === rows.length - 1} onPress={r.url ? () => go(r.url!) : undefined} />)}</Group> : <P quiet>{[t.email, t.phone].filter(Boolean).join(', ') || 'No contact yet'}</P>}
      {t.can_link && t.guess ? <Card><P>{`Is this ${t.guess.label ?? 'the same person'}?`}</P><Pair>
        <Button title="Yes, link" busy={busy === 'yes'} onPress={() => act('yes', { action: 'do', do: 'link', c: t.c, to: t.guess!.key })} />
        <Button kind="quiet" title="Not them" busy={busy === 'no'} onPress={() => act('no', { action: 'do', do: 'unlink', c: t.c })} /></Pair></Card> : null}
      {t.lines.length > shown.length ? <Button kind="quiet" title={`Show ${t.lines.length - shown.length} earlier`} onPress={() => setAll(true)} /> : all && t.more ? <P quiet>These are the newest 200.</P> : null}
      <View accessibilityRole="list" accessibilityLabel="Conversation" style={{ gap: space.s }}>
        {shown.length ? shown.map((l, i) => <Line key={`${l.conv}${l.at}${i}`} l={l} who={t.name} subject={l.subject !== shown[i - 1]?.subject} />) : <P quiet>Nothing was written yet.</P>}</View>
      {t.ways.length ? <Reply t={t} act={act} /> : null}
      {bad ? <Note kind="bad">{bad}</Note> : null}
      {t.can_take || t.can_done ? <Pair>{[
        t.can_done && t.waits ? <Button key="d" kind="quiet" title="No answer needed" busy={busy === 'done'} onPress={() => act('done', { action: 'do', do: 'done', c: t.c, at: newestShown(t.lines) })} /> : null,
        t.can_take ? <Button key="t" kind="quiet" title={t.mine ? 'Give back' : t.with ? `Take from ${t.with}` : 'Take it'} busy={busy === 'take'} onPress={() => act('take', { action: 'do', do: t.mine ? 'release' : 'take', c: t.c })} /> : null]}</Pair> : null}
      {t.can_link && !t.person ? <Button kind="quiet" title="Link to a customer" onPress={() => setLink(true)} /> : null}
      {t.can_link && joined.length ? <Fold title="Linked conversations">{joined.map((p) => <View key={p.conv} style={{ gap: space.xs }}><P>{`${word(p.channel)}, ${at(p.at)}`}</P>
        <Button kind="quiet" small title="Not theirs" busy={busy === p.conv} onPress={() => act(p.conv, { action: 'do', do: 'unlink', conv: p.conv, c: p.conv })} /></View>)}</Fold> : null}
      <Sheet open={link} onClose={() => setLink(false)} title="Link to a customer"><Find not={t.c} pick={(to) => { setLink(false); void act('link', { action: 'do', do: 'link', c: t.c, to }); }} /></Sheet>
    </Screen>);
}

function Line({ l, who, subject }: { l: InboxLine; who: string | null; subject: boolean }) {
  const { c } = useTheme(), ours = l.sent || l.note;
  return (
    <View style={{ alignSelf: ours ? 'flex-end' : 'flex-start', maxWidth: '88%', borderRadius: 14, padding: space.m, gap: 2, backgroundColor: l.note ? tint(c.warn, 0.12) : ours ? c.surface : c.card, borderWidth: 1, borderColor: c.line }}>
      <Small>{[l.note ? `Only staff${l.who ? `, ${l.who}` : ''}` : l.sent ? l.who ?? 'Us' : who ?? 'Visitor', word(l.channel), at(l.at)].join(', ')}</Small>
      {l.subject && subject ? <Text style={{ color: c.text, fontSize: type.body, fontWeight: '700' }}>{l.subject}</Text> : null}
      {l.body ? <Text selectable style={{ color: c.text, fontSize: type.body }}>{l.body}</Text> : null}
      {l.state ? <Small>{l.state}</Small> : null}
    </View>);
}

function Reply({ t, act }: { t: InboxThread; act: Act }) {
  const [by, setBy] = useState(() => wayFirst(t)?.channel), [text, setText] = useState(''), [subject, setSubject] = useState<string | null>(null), [held, setHeld] = useState<InboxWay | null>(null), [missing, setMissing] = useState(''), [busy, setBusy] = useState(false);
  const going = useRef(false), way = wayNow(t.ways, by, held)!, mail = way.channel === 'email', title = subject ?? answerSubject(t.lines, 'Your message to AdRunners');
  async function send() {
    if (going.current) return;
    const need = [mail && !title.trim() && 'a subject', text.trim().length < (mail ? 2 : 1) && 'a message'].filter(Boolean).join(' and ');
    setMissing(need ? `Write ${need} first.` : '');
    if (need) return;
    going.current = true; setBusy(true);
    const ok = await act('send', mail ? { action: 'email', id: way.id, to: way.to, subject: title, body: text } : { action: 'do', do: 'reply', c: t.c, channel: way.channel, id: way.id, body: text });
    going.current = false; setBusy(false); setHeld(null);
    if (ok) { setText(''); setSubject(null); }   // refused: what was typed stays
  }
  return (
    <Card>
      {t.ways.length > 1 ? <Picks label="Answer by" value={way.channel} onChange={(id) => { const w = t.ways.find((x) => x.channel === id)!; setBy(w.channel); setHeld(text ? w : null); }} options={t.ways.map((w) => ({ id: w.channel, label: word(w.channel) }))} /> : null}
      {mail ? <Field label="Subject" value={title} onChangeText={setSubject} maxLength={200} speak={false} /> : null}
      <Field label={way.channel === 'chat' ? 'Answer in the chat' : `${word(way.channel)} to ${way.to ?? 'them'}`} value={text} onChangeText={(v) => { setText(v); setHeld((h) => (v ? h ?? way : null)); }} multiline maxLength={mail ? 20000 : 2000} style={{ minHeight: 88 }} />
      <Button icon="send" title="Send" busy={busy} onPress={send} />
      {missing ? <Note kind="bad">{missing}</Note> : null}
    </Card>);
}

function Find({ not, pick }: { not: string; pick: (to: string) => void }) {
  const [q, setQ] = useState(''), find = useSettled(q.trim());
  return <View style={{ gap: space.m }}><SearchField label="Name, email or phone" value={q} onChange={setQ} autoFocus />{find.length > 1 ? <Found key={find} q={find} not={not} pick={pick} /> : <P quiet>Linking sends nothing to anybody.</P>}</View>;
}
function Found({ q, not, pick }: { q: string; not: string; pick: (to: string) => void }) {
  const s = useAsk<Array<{ key: string; label: string; detail?: string }>>({ what: 'find', q });
  if (!s.data) return s.err ? <Note kind="bad">{s.err}</Note> : <Skeleton rows={3} />;
  const rows = s.data.filter((f) => f.key !== not);
  return rows.length ? <Group>{rows.map((f, i) => <Row key={f.key} title={f.label} detail={f.detail} last={i === rows.length - 1} onPress={() => pick(f.key)} />)}</Group> : <P quiet>Nobody by that name.</P>;
}
