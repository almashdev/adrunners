import { useState } from 'react';
import { Text, View } from 'react-native';
import { Button, Card, Note, P, Pair, success, useTheme } from '../../ui';
import { Choice, DateField } from '../../pick';
import { space, type } from '../../theme';
import { pickArtwork } from '../account/native';
import type { MyDocuments } from './api';
import { openDocumentSent, sendDocument } from './files';
import { Heading } from './Shared';

type Doc = MyDocuments['docs'][number];
function Sent({ token, x }: { token: string; x: Doc }) {
  const { c } = useTheme();
  const [busy, setBusy] = useState(false), [bad, setBad] = useState<string | null>(null);
  return (
    <View style={{ gap: space.xs, borderTopWidth: 1, borderColor: c.line, paddingTop: space.s }}>
      <Text style={{ color: c.text, fontSize: type.body, fontWeight: '600' }}>{x.title}</Text>
      {x.again ? <Note kind="warn">{x.state}</Note> : <P quiet>{x.state}</P>}
      <Button kind="quiet" small title="Open the file" label={`Open the file of ${x.title}`} busy={busy} onPress={async () => { setBusy(true); setBad(await openDocumentSent(token, x.id, x.pdf)); setBusy(false); }} />
      {bad ? <Note kind="bad">{bad}</Note> : null}
    </View>
  );
}

/** What we asked this distributor for: where each document stands, and the next one from the camera, the photos or Files. */
export function Documents({ token, d, reload }: { token: string; d: MyDocuments; reload: () => void }) {
  const [id, setId] = useState(d.kinds[0]?.id ?? ''), [ends, setEnds] = useState(''), [busy, setBusy] = useState(false), [note, setNote] = useState<{ kind: 'ok' | 'bad'; text: string } | null>(null);
  const kind = d.kinds.find((k) => k.id === id) ?? d.kinds[0];
  async function send(from: 'camera' | 'library' | 'files') {
    if (!kind) return;
    setNote(null);
    if (kind.needs_end && !ends) { setNote({ kind: 'bad', text: 'Add the day it ends, as the document says.' }); return; }
    setBusy(true);
    try {
      const f = await pickArtwork(from);
      if (f) {
        const bad = await sendDocument(token, kind.id, kind.needs_end ? ends : '', f);
        if (bad) setNote({ kind: 'bad', text: bad }); else { success(); setEnds(''); setNote({ kind: 'ok', text: d.words.sent }); reload(); }
      }
    } catch (e) { setNote({ kind: 'bad', text: e instanceof Error ? e.message : 'The file could not be read. Try again.' }); } finally { setBusy(false); }
  }
  return (
    <Card><View style={{ gap: space.m }}>
      <Heading>{d.words.heading}</Heading>
      <P quiet>{d.words.intro}</P>
      {d.docs.length ? d.docs.map((x) => <Sent key={x.id} token={token} x={x} />) : <P quiet>{d.words.none}</P>}
      {kind ? (
        <>
          <Choice label={d.words.kind} value={kind.id} onChange={setId} options={d.kinds.map((k) => ({ id: k.id, label: k.name }))} />
          {kind.hint ? <P quiet>{kind.hint}</P> : null}
          {kind.needs_end ? <DateField label={d.words.ends} value={ends} onChange={setEnds} /> : null}
          <Button icon="camera" title="Take a photo and send it" busy={busy} onPress={() => send('camera')} />
          <Pair>
            <Button kind="quiet" icon="image" title="Photos" disabled={busy} onPress={() => send('library')} />
            <Button kind="quiet" icon="folder" title="PDF or file" disabled={busy} onPress={() => send('files')} />
          </Pair>
        </>) : null}
      {note ? <Note kind={note.kind}>{note.text}</Note> : null}
    </View></Card>
  );
}
