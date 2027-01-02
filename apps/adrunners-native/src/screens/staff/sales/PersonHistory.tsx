import { useState } from 'react';
import { View } from 'react-native';
import { CHANNEL_WORD, HISTORY_KINDS, at, updateTitle, type HistoryRow } from '@almash/kit/inbox';
import { go } from '../../../nav';
import { Button, Note, P, Picks, Row, Skeleton } from '../../../ui';
import { space } from '../../../theme';
import { ask, useAsk } from './inboxParts';

type Page = { rows: HistoryRow[]; more: boolean };
/** Everything of one advertiser, newest first: messages on every channel, their requests, the updates we sent and their visits. On their page. */
export function PersonHistory({ person }: { person: string }) {
  const [only, setOnly] = useState('');
  return <View style={{ gap: space.s }}>
    <Picks label="Which of it" value={only || 'all'} onChange={(id) => setOnly(id === 'all' ? '' : id)} options={HISTORY_KINDS.map(([id, label]) => ({ id: id || 'all', label }))} />
    <Rows key={only} person={person} only={only} /></View>;
}

function Rows({ person, only }: { person: string; only: string }) {
  const read = { what: 'history', person, ...(only ? { only } : {}) }, s = useAsk<Page>(read);
  const [older, setOlder] = useState<HistoryRow[]>([]), [more, setMore] = useState<boolean | null>(null), [busy, setBusy] = useState(false), [bad, setBad] = useState('');
  if (!s.data) return s.err ? <Note kind="bad">{s.err}</Note> : <Skeleton rows={3} />;
  const rows = [...s.data.rows, ...older];
  async function load() {
    setBusy(true);
    const r = await ask<Page>({ action: 'read', ...read, before: rows[rows.length - 1]?.at ?? '' });
    setBusy(false); setBad(r.ok ? '' : r.error);
    if (r.ok) { setOlder((o) => [...o, ...r.data.rows]); setMore(r.data.more); }
  }
  return <>
    {rows.length === 0 ? <P quiet>Nothing yet.</P> : rows.map((r, i) => (
      <Row key={`${r.at}${i}`} title={r.kind === 'update' ? updateTitle(r.title) : r.title ?? (r.note ? 'Note' : r.sent ? `From ${r.who ?? 'us'}` : 'From them')} trailing={at(r.at)}
        detail={[r.channel && CHANNEL_WORD[r.channel], r.detail?.slice(0, 240), r.state].filter(Boolean).join(', ') || undefined} last={i === rows.length - 1} onPress={r.url ? () => go(r.url!) : undefined} />))}
    {bad ? <Note kind="bad">{bad}</Note> : null}
    {more ?? s.data.more ? <Button kind="quiet" title="Show more" busy={busy} onPress={load} /> : null}
  </>;
}
