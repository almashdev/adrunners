import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Button, Card, Empty, Field, H1, Note, P, Screen, success, useTheme } from '../../ui';
import { space, type } from '../../theme';
import { pickArtwork } from '../account/native';
import type { RouteProps } from '../registry';
import type { PrintPage } from './api';
import { openPrintFile, sendPrint } from './files';
import { Expired, keep, useToken } from './Partner';
import { Heading, PullPage, useLoad, type PageRow } from './Shared';
import { partnerApi } from './session';

// The printer's page (/print-job/[token]), opened by the link in their email: the files, one next step, where it goes. The
// server never sends what an advertiser pays or how to reach them.
type Photo = { uri: string; name: string; type: string };

function Answer({ token, d, reload }: { token: string; d: PrintPage; reload: () => void }) {
  const [f, setF] = useState({ cost: d.initial.cost, ready_on: d.initial.ready_on, note: d.initial.note, tracking: '' });
  const [photo, setPhoto] = useState<Photo | null>(null), [busy, setBusy] = useState<string | null>(null), [bad, setBad] = useState<string | null>(null), [more, setMore] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => setF((o) => ({ ...o, [k]: v }));
  async function send(what: string) {
    setBusy(what); setBad(null);
    const e = await sendPrint(token, what, what === 'accept' ? { cost: f.cost, ready_on: f.ready_on, note: f.note } : what === 'date' ? { ready_on: f.ready_on } : what === 'shipped' ? { tracking: f.tracking } : {}, what === 'shipped' ? photo : null);
    setBusy(null);
    if (e) setBad(e); else { success(); setMore(false); reload(); }
  }
  async function pick(from: 'camera' | 'library') { setBad(null); try { const p = await pickArtwork(from); if (p) setPhoto(p); } catch (e) { setBad(e instanceof Error ? e.message : 'The photo could not be read.'); } }
  const date = <Field label="Ready on (year-month-day)" value={f.ready_on} onChangeText={set('ready_on')} placeholder="2027-01-10" maxLength={10} keyboardType="numbers-and-punctuation" />;
  const price = (
    <View style={{ gap: space.m }}>
      <Field label="Your price before tax, dollars" value={f.cost} onChangeText={set('cost')} keyboardType="decimal-pad" placeholder="850.00" />
      {date}
      <Field label="Note for us (optional)" value={f.note} onChangeText={set('note')} multiline maxLength={1000} />
      <P quiet>{d.acceptHelp}</P>
      <Button title={d.initial.cost ? 'Change my price' : 'Accept and send my price'} busy={busy === 'accept'} onPress={() => send('accept')} />
    </View>);
  return (
    <View style={{ gap: space.m }}>
      {d.step === 'accept' ? price : null}
      {d.step === 'wait' ? (more ? price : <Button kind="quiet" title="Change my price or date" onPress={() => setMore(true)} />) : null}
      {d.step === 'print' ? <Button title="Mark as printed" busy={busy === 'printed'} onPress={() => send('printed')} /> : null}
      {d.step === 'ship' ? (
        <>
          <Field label="Tracking number" value={f.tracking} onChangeText={set('tracking')} maxLength={200} autoCapitalize="characters" />
          <Button kind="quiet" title={photo ? 'Take another photo' : 'Or take a photo of the boxes'} onPress={() => pick('camera')} />
          <Button kind="quiet" title="Choose a photo" onPress={() => pick('library')} />
          {photo ? <Note kind="ok">Photo added.</Note> : null}
          <Button title="Mark as shipped" busy={busy === 'shipped'} onPress={() => send('shipped')} />
        </>) : null}
      {d.step === 'print' || d.step === 'ship' ? (more ? <>{date}<Button title="Send the new date" busy={busy === 'date'} onPress={() => send('date')} /></> : <Button kind="quiet" title={d.late} onPress={() => setMore(true)} />) : null}
      {bad ? <Note kind="bad">{bad}</Note> : null}
    </View>
  );
}

function FileRow({ token, l }: { token: string; l: PrintPage['lines'][number] }) {
  const { c } = useTheme();
  const [busy, setBusy] = useState(false), [bad, setBad] = useState<string | null>(null);
  return (
    <View style={{ gap: space.xs, paddingVertical: space.s }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.m }}><Text style={{ color: c.text, fontSize: type.body, fontWeight: '600', flexShrink: 1 }}>{l.label}</Text><Text style={{ color: c.text, fontSize: type.body, fontWeight: '800' }}>{l.quantity}</Text></View>
      <Text style={{ color: c.text2, fontSize: type.small }}>{l.spec}</Text>
      {l.file ? <Button kind="quiet" title={`Open the file${l.file_size ? `, ${l.file_size}` : ''}`} busy={busy} onPress={async () => { setBusy(true); setBad(await openPrintFile(token, l.file!, l.file_name)); setBusy(false); }} /> : null}
      {bad ? <Note kind="bad">{bad}</Note> : null}
    </View>
  );
}

export function PrintBody({ token, fromLink }: { token: string; fromLink?: string }) {
  const fn = useCallback(() => partnerApi.print(token), [token]);
  const { data: d, err, reload } = useLoad(fn);
  useEffect(() => { if (d) keep('printer', token, fromLink); }, [d, token, fromLink]);
  if (err?.code === 'not_found') return <Expired kind="printer" />;
  const rows: PageRow[] = d ? [
    { key: 'h', node: <View style={{ gap: space.s }}><P quiet>{d.tag}</P><H1>{d.title}</H1><P>{d.lead}</P></View> },
    ...(d.cancelled ? [] : [
      { key: `next-${d.step}`, node: <Card><View style={{ gap: space.s }}><Heading>{d.nextHeading}</Heading>{d.status ? <P>{d.status}</P> : null}{d.price ? <P quiet>{d.price}</P> : null}<Answer key={d.step} token={token} d={d} reload={reload} /></View></Card> },
      { key: 'files', node: <Card><Heading>{d.filesHeading}</Heading>{d.paper ? <P>{d.paper}</P> : null}{d.lines.map((l, i) => <FileRow key={i} token={token} l={l} />)}</Card> },
      { key: 'to', node: <Card><Heading>{d.deliverHeading}</Heading>{d.deliverTo ? <P>{d.deliverTo}</P> : null}{d.note ? <P quiet>{d.note}</P> : null}</Card> }
    ])
  ] : [];
  return <PullPage rows={rows} loading={!d} err={err ? err.text : null} onRefresh={reload} onTryAgain={reload} />;
}
/** /print-job/[token] */
export function PrintJob({ params }: RouteProps) { return <PrintBody token={params.token ?? ''} fromLink={params.token ?? ''} />; }
/** The printer portal's tab: the last order opened on this phone. */
export function PrinterHome() { const t = useToken('printer'); return t ? <PrintBody token={t} /> : <Screen><Empty title="No order yet" body="Open the link in your email to add your print order." /></Screen>; }
