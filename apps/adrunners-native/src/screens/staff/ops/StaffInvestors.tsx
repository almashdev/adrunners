import { useState } from 'react';
import { View } from 'react-native';
import { Button, Field, Note, P } from '../../../ui';
import { space } from '../../../theme';
import type { RouteProps } from '../../registry';
import { openInvestorVersion, opsApi, pickArtwork, uploadFile } from './native';
import { Disclose, Line, OpsPage, Panel, StaffBadge } from './parts';
import { docLine, longDate, fileSize, type InvestorAdmin, type LibraryItem } from './investors';

type Say = { ok: boolean; m: string } | null;
const Said = ({ s }: { s: Say }) => (s ? <Note kind={s.ok ? 'ok' : 'bad'}>{s.m}</Note> : null);

/** A document form: a PDF from Files or a link, with the section and title for a new document. */
function DocForm({ item, kinds, next, onDone }: { item?: LibraryItem; kinds: Array<{ key: string; label: string }>; next?: number; onDone: () => void }) {
  const [kind, setKind] = useState(kinds[0]?.key ?? '_new');
  const [kindLabel, setKindLabel] = useState(''); const [title, setTitle] = useState(''); const [link, setLink] = useState(''); const [note, setNote] = useState('');
  const [file, setFile] = useState<{ uri: string; name: string; type: string } | null>(null);
  const [busy, setBusy] = useState(false); const [said, setSaid] = useState<Say>(null);
  const missing = item ? (!file && !link.trim() ? 'Choose a PDF or add a link.' : '') : (title.trim().length < 3 ? 'Add a title of at least 3 letters.' : !file && !link.trim() ? 'Choose a PDF or add a link.' : kind === '_new' && !kindLabel.trim() ? 'Name the new section.' : '');
  async function send() {
    setBusy(true); setSaid(null);
    const fields: Record<string, string> = item ? { item: item.id } : { kind, ...(kind === '_new' ? { kind_label: kindLabel.trim() } : {}), title: title.trim() };
    if (link.trim()) fields.link_url = link.trim();
    if (note.trim()) fields.note = note.trim();
    const r = await uploadFile('/staff/ops/investors-file', fields, file, 'Saved.');
    setBusy(false); setSaid({ ok: r.ok, m: r.message });
    if (r.ok) { setFile(null); setLink(''); setNote(''); setTitle(''); onDone(); }
  }
  return (
    <View style={{ gap: space.s }}>
      {item ? null : (
        <>
          <P quiet>Section</P>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
            {[...kinds, { key: '_new', label: 'A new section' }].map((k) => <Button key={k.key} kind={kind === k.key ? 'primary' : 'quiet'} title={k.label} onPress={() => setKind(k.key)} />)}
          </View>
          {kind === '_new' ? <Field label="New section name" value={kindLabel} onChangeText={setKindLabel} maxLength={60} /> : null}
          <Field label="Title" value={title} onChangeText={setTitle} maxLength={120} />
        </>)}
      <Button kind="quiet" title={file ? `PDF chosen: ${file.name}` : 'Choose a PDF (under 20 MB)'} onPress={async () => { try { const f = await pickArtwork('files'); if (f) setFile(f); } catch (e) { setSaid({ ok: false, m: e instanceof Error ? e.message : 'That did not work.' }); } }} />
      <Field label="Or a link to the deck (https)" value={link} onChangeText={setLink} autoCapitalize="none" keyboardType="url" maxLength={500} placeholder="https://" />
      {item ? <Field label="What changed (optional)" value={note} onChangeText={setNote} maxLength={500} /> : null}
      {missing ? <Note kind="warn">{missing}</Note> : null}
      <Said s={said} />
      <Button title={item ? `Add version ${(next ?? item.version + 1)}` : 'Add the document'} busy={busy} disabled={!!missing} onPress={send} />
    </View>
  );
}

function Item({ i, kinds, onDone }: { i: LibraryItem; kinds: Array<{ key: string; label: string }>; onDone: () => void }) {
  const [said, setSaid] = useState<Say>(null);
  return (
    <View style={{ gap: space.s }}>
      <Line sub={docLine(i)}>{`${i.title}${i.archived ? ' (Hidden)' : ''}`}</Line>
      <Button kind="quiet" title={i.archived ? 'Show to investors' : 'Hide from investors'} onPress={async () => { const r = await opsApi.investorsAct({ what: 'archive', item: i.id, archived: i.archived ? 'false' : 'true' }); setSaid(r.ok ? { ok: true, m: r.data.message } : { ok: false, m: r.error }); if (r.ok) onDone(); }} />
      <Said s={said} />
      <Disclose title="Replace or see versions">
        <DocForm item={i} kinds={kinds} onDone={onDone} />
        {(i.history ?? []).map((h) => <Version key={h.id} h={h} />)}
      </Disclose>
    </View>
  );
}
function Version({ h }: { h: NonNullable<LibraryItem['history']>[number] }) {
  const [err, setErr] = useState<string | null>(null);
  return <View><P quiet>{`Version ${h.version}, ${longDate(h.created_at)}${h.uploaded_by ? `, ${h.uploaded_by}` : ''}${h.note ? `: ${h.note}` : ''}${h.size_bytes ? `, ${fileSize(h.size_bytes)}` : ''}`}</P><Button kind="quiet" title="Open" onPress={async () => setErr(await openInvestorVersion(h.id))} />{err ? <Note kind="bad">{err}</Note> : null}</View>;
}

function Person({ v, onDone }: { v: InvestorAdmin['investors'][number]; onDone: () => void }) {
  const [said, setSaid] = useState<Say>(null);
  const run = async (b: Parameters<typeof opsApi.investorsAct>[0]) => { const r = await opsApi.investorsAct(b); setSaid(r.ok ? { ok: true, m: r.data.message } : { ok: false, m: r.error }); if (r.ok) onDone(); };
  return (
    <View style={{ gap: space.xs }}>
      <Line sub={`${v.email}${v.last_seen_at ? `, last seen ${longDate(v.last_seen_at)}` : ', not signed in yet'}`}>{v.name}</Line>
      <View style={{ flexDirection: 'row' }}><StaffBadge status={v.status === 'active' ? 'approved' : v.status} /></View>
      {v.status === 'active' ? <Button kind="quiet" title="Send sign-in link" onPress={() => run({ what: 'send_link', id: v.id, name: v.name })} /> : null}
      <Button kind="quiet" title={v.status === 'active' ? 'Pause' : 'Let in again'} onPress={() => run({ what: 'save_investor', id: v.id, status: v.status === 'active' ? 'paused' : 'active' })} />
      <Said s={said} />
    </View>
  );
}

function AddInvestor({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState(''); const [email, setEmail] = useState(''); const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false); const [said, setSaid] = useState<Say>(null);
  const missing = name.trim().length < 2 ? 'Add a name.' : !/^\S+@\S+\.\S+$/.test(email.trim()) ? 'Add an email address.' : '';
  return (
    <View style={{ gap: space.s }}>
      <Field label="Name" value={name} onChangeText={setName} maxLength={120} autoComplete="off" />
      <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" maxLength={254} autoComplete="off" />
      <Field label="Note (optional, staff only)" value={note} onChangeText={setNote} maxLength={500} />
      {missing ? <Note kind="warn">{missing}</Note> : null}
      <Said s={said} />
      <Button title="Add and send the portal link" busy={busy} disabled={!!missing} onPress={async () => { setBusy(true); const r = await opsApi.investorsAct({ what: 'save_investor', name: name.trim(), email: email.trim(), note: note.trim() }); setBusy(false); setSaid(r.ok ? { ok: true, m: r.data.message } : { ok: false, m: r.error }); if (r.ok) { setName(''); setEmail(''); setNote(''); onDone(); } }} />
    </View>
  );
}

/** /staff/investors (Admin only): the document library with its versions, and the people let into the investor portal. */
export function StaffInvestors({ path }: RouteProps) {
  const load = async () => { const r = await opsApi.investors(); return r.ok ? { ok: true as const, data: r.data as unknown as InvestorAdmin } : r; };
  return (
    <OpsPage path={path.split('?')[0]!} title="Investors" load={load}>
      {(d, reload) => {
        const kinds = d.library.kinds;
        return (
          <View style={{ gap: space.m }}>
            <Panel title="Documents">
              <P quiet>A replacement is a new version: every earlier one stays here. Every active investor is emailed once per version.</P>
              {kinds.map((k) => (
                <View key={k.key} style={{ gap: space.s }}>
                  <P>{k.label}</P>
                  {k.items.length ? k.items.map((i) => <Item key={i.id} i={i} kinds={kinds} onDone={reload} />) : <P quiet>Nothing in this section yet.</P>}
                </View>))}
              <Disclose title="Add a document" open={kinds.every((k) => !k.items.length)}><DocForm kinds={kinds} onDone={reload} /></Disclose>
            </Panel>
            <Panel title="People">
              <P quiet>An investor signs in with a one-time link emailed to them. Pausing or ending an investor signs them out at once.</P>
              {d.investors.map((v) => <Person key={v.id} v={v} onDone={reload} />)}
              <Disclose title="Add an investor"><AddInvestor onDone={reload} /></Disclose>
            </Panel>
          </View>);
      }}
    </OpsPage>
  );
}
