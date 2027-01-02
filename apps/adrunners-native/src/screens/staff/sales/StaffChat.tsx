import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Keyboard, Text, View, type ScrollViewInstance } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { Badge, Button, Empty, Field, Group, H1, NothingOpen, Note, P, Pair, Panes, Picks, Row, Screen, Skeleton, success, SwitchRow, usePanes, useTheme } from '../../../ui';
import { space, tint, type } from '../../../theme';
import type { RouteProps } from '../../registry';
import { StaffGate } from '../StaffGate';
import type { ChatRow, ChatThread } from './salesApi';
import { replyReach, tasteLine } from '@almash/kit/src/chat/reply-path.ts';
import { salesApi } from './salesSession';
import { CHAT_FILTERS, CHAT_POLL_MS, CHAT_WORD, chatButtons, queryOf } from './sales';
import { Small } from './shared';

/** Live chat: visitors waiting for a person come first. Reply, take, hand back, staff-only note, close and reopen. Polls every 4 seconds while open. */
export function StaffChat({ path }: RouteProps) {
  const c = queryOf(path).c ?? null;   // an alert opens its chat
  return <StaffGate path="/staff/chat">{() => <Inbox key={c} start={c} />}</StaffGate>;
}

function Inbox({ start }: { start: string | null }) {
  const { c } = useTheme();
  const focused = useIsFocused(), two = usePanes();
  const [filter, setFilter] = useState('open');
  const [rows, setRows] = useState<ChatRow[] | null>(null);
  const [sel, setSel] = useState<string | null>(start);
  const [thread, setThread] = useState<ChatThread | null>(null);
  const [error, setError] = useState('');
  const [text, setText] = useState('');
  const [note, setNote] = useState(false);
  const [busy, setBusy] = useState(false);
  const lastType = useRef(0);
  const end = useRef<ScrollViewInstance>(null);
  const said = thread?.messages.length ?? 0;
  useEffect(() => { if (said) { const t = setTimeout(() => end.current?.scrollToEnd({ animated: true }), 120); return () => clearTimeout(t); } }, [said]);
  // the keyboard takes half the page: the newest message stays in sight above the reply box
  useEffect(() => { const s = Keyboard.addListener('keyboardDidShow', () => setTimeout(() => end.current?.scrollToEnd({ animated: true }), 60)); return () => s.remove(); }, []);
  const load = useCallback(async () => {
    const i = await salesApi.chat({ action: 'inbox', status: filter });
    if (i.ok && Array.isArray(i.data.chats)) { setRows(i.data.chats); setError(''); } else if (!i.ok) setError(i.error);
    if (sel) {
      const t = await salesApi.chat({ action: 'thread', id: sel });
      if (t.ok && t.data.id) setThread(t.data as ChatThread); else if (!t.ok) setError(t.error);
    }
  }, [filter, sel]);
  useEffect(() => {
    if (!focused) return;
    Promise.resolve().then(load);
    const t = setInterval(() => { if (AppState.currentState === 'active') load(); }, CHAT_POLL_MS);
    return () => clearInterval(t);
  }, [focused, load]);

  async function act(action: string, extra: Record<string, unknown> = {}) {
    if (!sel) return;
    setBusy(true);
    const r = await salesApi.chat({ action, id: sel, ...extra });
    setBusy(false);
    if (!r.ok || r.data.ok === false) { setError(r.ok ? String(r.data.error ?? 'That did not work. Try again.') : r.error); return; }
    setError(''); success(); await load();
  }
  async function send() {
    const body = text.trim();
    if (!body) return;
    await act(note ? 'note' : 'reply', { body });
    setText('');
  }
  function typing(v: string) {
    setText(v);
    const now = Date.now();
    if (!note && sel && now - lastType.current > 3000) { lastType.current = now; salesApi.chat({ action: 'typing', id: sel }); }
  }

  const chat = sel ? (
      <Screen scrollRef={end} foot={thread ? (
        <>
          {error ? <Note kind="bad">{error}</Note> : null}
          {thread.status === 'closed' ? <P quiet>This chat is closed.</P> : (
            <>
              <Field label={note ? 'Staff-only note' : 'Reply'} value={text} onChangeText={typing} multiline placeholder={note ? 'A note only staff see' : 'Reply to the visitor'} maxLength={2000} style={{ minHeight: 56 }} />
              {/* on one line: with the keyboard open the closed Duo has room for this and the last message, no more */}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.l }}>
                <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 170 }}><SwitchRow label="Staff-only note" value={note} onChange={setNote} /></View>
                <View style={{ flexGrow: 1 }}><Button icon={note ? undefined : 'send'} title={note ? 'Add note' : 'Send'} busy={busy} disabled={!text.trim()} onPress={send} /></View>
              </View>
            </>)}
        </>) : undefined}>
        {two ? null : <Button kind="ghost" small icon="chevron-left" title="All chats" onPress={() => { setSel(null); setThread(null); }} />}
        {!thread ? <Skeleton rows={5} /> : (
          <>
            <H1>{thread.name ?? thread.number}</H1>
            <View style={{ flexDirection: 'row' }}><Badge kind={thread.status === 'waiting' ? 'warn' : 'quiet'}>{CHAT_WORD[thread.status] ?? thread.status}</Badge></View>
            {thread.visitor_online ? <Small>On the site now</Small> : null}
            <P quiet>{[thread.email, thread.phone, thread.page].filter(Boolean).join(', ') || 'No contact yet'}</P>
            {thread.reason ? <P quiet>Handed over: {thread.reason}</P> : null}
            {tasteLine(thread.tastes) ? <P>{tasteLine(thread.tastes)}</P> : null}
            <Pair>{chatButtons(thread.status).map(([a, label]) => <Button key={a} kind="quiet" title={label} busy={busy} onPress={() => act(a)} />)}</Pair>
            <View accessibilityRole="list" accessibilityLabel="Conversation" style={{ gap: space.s }}>
              {thread.messages.map((m) => {
                const mine = m.sender !== 'visitor';
                return (
                  <View key={m.id} style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '85%', borderRadius: 14, padding: space.m, backgroundColor: m.staff_only ? tint(c.warn, 0.12) : mine ? c.surface : c.card, borderWidth: 1, borderColor: c.line }}>
                    {m.staff_only ? <Small>Staff only</Small> : m.sender === 'staff' && m.staff ? <Small>{m.staff}</Small> : null}
                    <Text selectable style={{ color: c.text, fontSize: type.body }}>{m.body}</Text>
                  </View>);
              })}
              {thread.visitor_typing ? <Small>The visitor is typing...</Small> : null}
            </View>
            {thread.status === 'closed' ? null : replyReach(thread).ok ? <Small>{replyReach(thread).text}</Small> : <Note kind="warn">{replyReach(thread).text}</Note>}
          </>)}
      </Screen>
  ) : <NothingOpen icon="message-circle" title="No chat open" body="Pick one from the list to read and answer it here." />;
  const list = (
    <Screen onRefresh={load}>
      <H1>Live chat</H1>
      <P quiet>Visitors on the website. The assistant answers first and hands over when a person is needed.</P>
      <Picks label="Which chats" value={filter} onChange={(id) => { setFilter(id); setRows(null); }} options={CHAT_FILTERS.map(([id, label]) => ({ id: id as string, label }))} />
      {error ? <Note kind="bad">{error}</Note> : null}
      {rows === null && !error ? <Skeleton rows={5} /> : rows && rows.length === 0 ? <Empty title="No chats here." /> : (
        <Group>{(rows ?? []).map((r, i, all) => (
          <Row key={r.id} icon="message-circle" title={r.name ?? r.number} detail={r.last_body ?? undefined} badge={<Badge kind={r.unread > 0 ? 'warn' : 'quiet'}>{r.unread > 0 ? `${r.unread} new` : CHAT_WORD[r.status] ?? r.status}</Badge>} last={i === all.length - 1} onPress={() => { if (r.id !== sel) { setSel(r.id); setThread(null); setText(''); } }} />))}</Group>)}
    </Screen>
  );
  return <Panes open={!!sel} list={list} detail={chat} />;
}
