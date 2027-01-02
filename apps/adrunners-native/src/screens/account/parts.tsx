import { useState } from 'react';
import { go } from '../../nav';
import { longDate, money } from '../../api';
import type { Owed } from './api';
import { Text, View } from 'react-native';
import { Button, Field, Note, P, success, useTheme } from '../../ui';
import { space, type } from '../../theme';
import { acct, Chips, Says, Section, useLoad, type Said } from './controls';
import { getToken } from '../../session';
import { FilePicks } from '../../FilePicks';
import { openFile } from './native';
import { artworkProblem } from './util';

/** Answer the question of our team on an open request (same words as the site). */
export function QuestionAnswer({ token, onDone }: { token: string; onDone?: () => void }) {
  const [text, setText] = useState(''); const [busy, setBusy] = useState(false); const [said, setSaid] = useState<Said>(null);
  if (said?.kind === 'ok') return <Says said={said} />;
  return (
    <View style={{ gap: space.m }}>
      <Field label="Your answer" value={text} onChangeText={setText} multiline numberOfLines={3} maxLength={2000} />
      <Button title="Send my answer" busy={busy} disabled={busy || text.trim().length < 2} onPress={async () => { setBusy(true); setSaid(null); const r = await acct.answer(token, text); setBusy(false); setSaid(r.ok ? { kind: 'ok', text: r.data.message } : { kind: 'bad', text: r.error }); if (r.ok) { success(); onDone?.(); } }} />
      <Says said={said} />
    </View>
  );
}

/** Report a problem on a booked slot: what to do now shows at once, before anything is sent. */
export function ProblemForm({ token, kinds, onDone }: { token: string; kinds: Array<{ id: string; label: string; help: string }>; onDone?: () => void }) {
  const [kind, setKind] = useState(''); const [body, setBody] = useState(''); const [busy, setBusy] = useState(false); const [said, setSaid] = useState<Said>(null);
  if (said?.kind === 'ok') return <Says said={said} />;
  const k = kinds.find((x) => x.id === kind);
  async function send() {
    setBusy(true); setSaid(null);
    const r = await acct.problem(token, kind, body.trim());
    setBusy(false); setSaid(r.ok ? { kind: 'ok', text: r.data.message } : { kind: 'bad', text: r.error });
    if (r.ok) { success(); onDone?.(); }
  }
  return (
    <View style={{ gap: space.m }}>
      <Chips label="What is it about?" value={kind} onChange={setKind} options={kinds.map((x) => ({ id: x.id, label: x.label }))} />
      {k ? <>
        <Note kind={k.id === 'safety' ? 'bad' : 'ok'}>{k.help}</Note>
        <Field label="What happened" value={body} onChangeText={setBody} multiline numberOfLines={4} maxLength={4000} />
        {body.trim().length < 3 ? <P quiet>Still needed: what happened.</P> : null}
        <Button title="Send my report" busy={busy} disabled={busy || body.trim().length < 3} onPress={send} /></> : null}
      <Says said={said} />
    </View>
  );
}

/** Accept the new run date we propose, or keep the one you have. */
export function OfferAnswer({ token, onDone }: { token: string; onDone?: () => void }) {
  const [busy, setBusy] = useState<boolean | null>(null); const [said, setSaid] = useState<Said>(null);
  async function send(accept: boolean) {
    setBusy(accept); setSaid(null);
    const r = await acct.offer(token, accept);
    setBusy(null); setSaid(r.ok ? { kind: 'ok', text: r.data.message } : { kind: 'bad', text: r.error });
    if (r.ok) { success(); onDone?.(); }
  }
  if (said?.kind === 'ok') return <Says said={said} />;
  return (
    <View style={{ gap: space.m }}>
      <Button icon="check" title="Move my slot" onPress={() => send(true)} busy={busy === true} disabled={busy !== null} />
      <Button kind="quiet" title="Keep my date" onPress={() => send(false)} busy={busy === false} disabled={busy !== null} />
      <Says said={said} />
    </View>
  );
}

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

/** Still to pay (REQ-112): every open amount with its own Pay button, and the total when there are two or more. */
export function StillToPay({ rows, onDone }: { rows: Owed[]; onDone: () => void }) {
  const { c } = useTheme();
  const [busy, setBusy] = useState<string | null>(null); const [said, setSaid] = useState<Said>(null);
  if (!rows.length) return null;
  async function pay(r: Owed) {
    if (r.kind !== 'balance') return go(`/my-request/${r.token}`);   // the terms are signed there
    setBusy(r.key); setSaid(null);
    const x = await acct.payBalance(r.token);
    setBusy(null);
    if (!x.ok) return setSaid({ kind: 'bad', text: x.error });
    if (x.data.link) return go(`/pay/${x.data.link}`);
    setSaid({ kind: 'ok', text: x.data.message }); onDone();
  }
  return (
    <Section title={rows.length > 1 ? `Still to pay: ${money(rows.reduce((n, r) => n + r.cents, 0))}` : 'Still to pay'}>
      {rows.map((r) => (
        <View key={r.key} style={{ gap: space.s }}>
          <Text style={{ color: c.text, fontSize: type.body, fontWeight: '600' }}>{r.title}: {money(r.cents)}</Text>
          {r.note ? <P quiet>{r.note}</P> : null}
          {r.dueOn ? (r.overdue ? <Text style={{ color: c.bad, fontSize: type.body, fontWeight: '600' }}>Overdue since {longDate(r.dueOn)}</Text> : <P>Due {longDate(r.dueOn)}</P>) : null}
          {r.how ? <Note kind="warn">{r.how}</Note> : <Button title={`Pay ${money(r.cents)} for ${r.key}`} onPress={() => pay(r)} busy={busy === r.key} disabled={busy !== null} />}
        </View>))}
      <Says said={said} />
    </Section>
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

/** The proof beside the answer: its files when the person of this request is signed in, else the way to sign in and come back here. */
export function ProofFiles({ number, token }: { number: string; token: string }) {
  const a = useLoad(async () => ((await getToken()) ? acct.account() : { ok: false as const, error: '', code: 'auth' }), []);
  const files = a.data?.bookings.find((b) => b.number === number)?.files ?? [];
  return (
    <View style={{ gap: space.s }}>
      {files.map((f) => <FileButton key={f.id} title={f.label || 'Artwork file'} path={`/artwork/${f.id}/file`} filename={`${number}-${f.label || 'artwork'}`} />)}
      {files.length || a.busy ? null : a.data ? <P>{`You are signed in as ${a.data.email}. The proof opens for the email of this request: sign out in your account, then sign in with that one.`}</P>
        : a.error && !a.auth ? <><Note kind="bad">{a.error}</Note><Button kind="quiet" title="Try again" onPress={a.load} /></>
        : <Button kind="quiet" icon="log-in" title="Sign in to open the proof" onPress={() => go(`/sign-in?next=${encodeURIComponent(`/my-request/${token}`)}`)} />}
      <P quiet>Check every word, price and phone number: what you approve is what is printed.</P>
    </View>
  );
}
