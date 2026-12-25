import { useState } from 'react';
import { Text, View } from 'react-native';
import { Button, Field, Note, P, success, useTheme } from '../../ui';
import { space, type } from '../../theme';
import { acct, Says, type Said } from './controls';
import { FilePicks } from '../../FilePicks';
import { openFile } from './native';
import { artworkProblem } from './util';

/** Approve the proof, or say what to change (same words as the site). */
export function ProofAnswer({ token, onDone }: { token: string; onDone?: () => void }) {
  const [note, setNote] = useState(''); const [busy, setBusy] = useState<'ok' | 'change' | null>(null); const [said, setSaid] = useState<Said>(null);
  async function send(approve: boolean) {
    setBusy(approve ? 'ok' : 'change'); setSaid(null);
    const r = await acct.proof(token, approve, approve ? '' : note);
    setBusy(null);
    setSaid(r.ok ? { kind: 'ok', text: r.data.message } : { kind: 'bad', text: r.error });
    if (r.ok) { success(); onDone?.(); }
  }
  if (said?.kind === 'ok') return <Says said={said} />;
  return (
    <View style={{ gap: space.m }}>
      <Button icon="check" title="Approve the proof" onPress={() => send(true)} busy={busy === 'ok'} disabled={busy !== null} />
      <Field label="What should we change?" value={note} onChangeText={setNote} multiline numberOfLines={3} maxLength={1000} />
      <Button kind="quiet" title="Ask for changes" onPress={() => send(false)} busy={busy === 'change'} disabled={busy !== null} />
      <Says said={said} />
    </View>
  );
}

/** Upload artwork for one slot booking: several from the photo library or Files, or the camera, sent while the person carries on. The server runs the site's checks (type from the bytes, size, pixels). */
export function ArtworkUpload({ bookingId, maxMb, onDone }: { bookingId: string; maxMb: number; onDone: () => void }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: space.s, padding: space.m, borderRadius: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: c.line }}>
      <Text style={{ color: c.text, fontSize: type.body, fontWeight: '600' }}>Upload artwork</Text>
      <P quiet>PNG, JPEG or PDF, up to {maxMb} MB each. Choose several at once.</P>
      <FilePicks group={`artwork:${bookingId}`} sender="artwork" args={{ booking_id: bookingId }} mb={maxMb} most={10} check={(t, size) => artworkProblem(t, size, maxMb)} done="Uploaded. Thank you." onDone={onDone} />
    </View>
  );
}

/** A file the member may open (artwork, proof, signed document, receipt): downloads it and opens the share sheet. */
export function FileButton({ title, path, filename, signedIn = true }: { title: string; path: string; filename: string; signedIn?: boolean }) {
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  return (
    <View>
      <Button kind="quiet" icon="download" title={title} busy={busy} onPress={async () => { setBusy(true); setErr(await openFile(path, filename, signedIn)); setBusy(false); }} />
      {err ? <Note kind="bad">{err}</Note> : null}
    </View>
  );
}
