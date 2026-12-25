import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { MAX_SHOTS } from '@almash/kit/bug-report';
import { BUG_REPORT, BUG_SHOT } from '@almash/kit/bug-report/queue';
import { useUploads } from '@almash/kit/uploads';
import { FileLine } from '../../../FilePicks';
import { BUILD } from '../../../session';
import { uploads, useSaved } from '../../../uploads';
import { go } from '../../../nav';
import { Badge, Button, Card, Columns, Field, H2, Note, P, Picks, success } from '../../../ui';
import { space } from '../../../theme';
import type { RouteProps } from '../../registry';
import { when } from '../words';
import { opsApi } from './native';
import { Facts, FileButton, OpsPage, Panel, Rows } from './parts';

interface Report { id: string; number: string; status: string; severity: string; page_path: string; happened: string; created_at: string; reporter: { name: string } | null;
  expected?: string | null; steps?: string | null; context?: Record<string, unknown>; client_logs?: Array<{ at: string; kind: string; msg: string; status?: number }>;
  screenshots?: unknown[]; admin_notes?: string | null; fixed_in?: string | null }
type Data = Partial<Report> & { reports?: Report[]; can_triage: boolean; statuses: Record<string, string>; severities: Record<string, string> };

function Triage({ r, statuses, done }: { r: Report; statuses: Record<string, string>; done: () => void }) {
  const [status, setStatus] = useState(r.status);
  const [note, setNote] = useState(r.admin_notes ?? '');
  const [fixed, setFixed] = useState(r.fixed_in ?? '');
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ ok: boolean; m: string } | null>(null);
  async function save() {
    setBusy(true); setSaid(null);
    const out = await opsApi.bugReportSave({ id: r.id, status, note, fixed_in: fixed });
    setBusy(false);
    if (out.ok) { success(); setSaid({ ok: true, m: out.data.message }); done(); } else setSaid({ ok: false, m: out.error });
  }
  return (
    <Panel title="Triage">
      <Picks label="Status" value={status} onChange={setStatus} options={Object.entries(statuses).map(([id, label]) => ({ id, label }))} />
      <Field label="Notes" value={note} onChangeText={setNote} multiline maxLength={8000} />
      <Field label="Fixed in" value={fixed} onChangeText={setFixed} maxLength={40} />
      <Button title="Save" busy={busy} onPress={save} />
      {said ? <Note kind={said.ok ? 'ok' : 'bad'}>{said.m}</Note> : null}
    </Panel>
  );
}

/** The website's "Report a bug" form. Pictures go out in the background, and the report follows by itself when they are there. */
function NewReport({ severities, done }: { severities: Record<string, string>; done: () => void }) {
  const [v, setV] = useState({ happened: '', expected: '', steps: '', screen: '', severity: 'annoying' });
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ ok: boolean; m: string } | null>(null);
  const [key, setKey] = useState<string>(randomUUID), group = `bug:${key}`, [last, setLast] = useState('');
  useUploads(uploads);
  useEffect(() => {
    const hide = uploads.show(group);
    return () => { hide(); if (!uploads.finishes.some((f) => f.group === group)) uploads.clear(group); };   // left without sending
  }, [group]);
  useSaved(last, () => { setSaid({ ok: true, m: 'Your report is sent. An Admin looks at it next.' }); done(); });
  const pics = uploads.group(group);
  const set = (k: keyof typeof v) => (x: string) => setV((was) => ({ ...was, [k]: x }));
  const short = v.happened.trim().length < 30;
  const clean = () => setV({ ...v, happened: '', expected: '', steps: '', screen: '' });
  async function add() { setBusy(true); setSaid(null); const no = await uploads.pick('library', { group, sender: BUG_SHOT, args: { group: key, kind: 'upload' }, max: MAX_SHOTS, maxMb: 5 }); setBusy(false); if (no) setSaid({ ok: false, m: no }); }
  async function send() {
    if (pics.some((j) => j.state === 'refused')) return setSaid({ ok: false, m: 'A picture was not sent. Retry it or remove it, then send the report.' });
    if (pics.length) {
      const args = { portal: 'staff', page: '/staff', happened: v.happened, expected: v.expected, steps: v.steps, severity: v.severity, group: key, logs: [], context: { app: Platform.OS, screen: v.screen, build: BUILD, capture: 'upload' } };
      if (!uploads.finishWhenSent({ group, kind: BUG_REPORT, args, label: 'Your bug report', href: '/staff/bug-reports' })) return setSaid({ ok: false, m: uploads.words.signIn });
      setLast(group); success(); clean(); setKey(randomUUID());
      return setSaid({ ok: true, m: 'Your report is on its way. It goes by itself when its pictures are there, so you can carry on.' });
    }
    setBusy(true); setSaid(null);
    const r = await opsApi.bugReportNew({ ...v, platform: Platform.OS });
    setBusy(false);
    if (r.ok) { success(); setSaid({ ok: true, m: r.data.message }); clean(); done(); } else setSaid({ ok: false, m: r.error });
  }
  return (
    <Panel title="Report a problem">
      <Field label="What happened" hint={short && v.happened ? `${30 - v.happened.trim().length} more characters` : 'Say it in at least 30 characters.'} value={v.happened} onChangeText={set('happened')} multiline maxLength={4000} />
      <Field label="Which screen (optional)" value={v.screen} onChangeText={set('screen')} maxLength={80} />
      <Field label="What you expected (optional)" value={v.expected} onChangeText={set('expected')} maxLength={2000} />
      <Picks label="How bad is it" value={v.severity} onChange={set('severity')} options={Object.entries(severities).map(([id, label]) => ({ id, label }))} />
      <Button kind="quiet" icon="image" title="Add pictures" disabled={busy || pics.length >= MAX_SHOTS} onPress={add} />
      {pics.length ? <P quiet>{uploads.line(group)}</P> : null}
      {pics.map((j, i) => <FileLine key={j.id} job={j} n={i + 1} />)}
      <Button title="Send the report" busy={busy} disabled={short} onPress={send} />
      {said ? <Note kind={said.ok ? 'ok' : 'bad'}>{said.m}</Note> : null}
    </Panel>
  );
}

/** /staff/bug-reports: an Admin sees every report and sets its status; everyone else sees their own. ?id= opens one. */
export function StaffBugReports({ path }: RouteProps) {
  const [base, q] = path.split('?');
  const id = /(?:^|&)id=([0-9a-f-]{36})/.exec(q ?? '')?.[1];
  return (
    <OpsPage<Data> key={id ?? 'all'} path={base!} title="Bug reports" load={() => opsApi.bugReports<Data>(id)}>
      {(d, reload) => {
        if (!id) return (<>
          <NewReport severities={d.severities} done={reload} />
          <Rows rows={d.reports ?? []} empty="No bug reports yet." render={(r) => (
            <Card onPress={() => go(`/staff/bug-reports?id=${r.id}`)}>
              <View style={{ gap: space.xs }}>
                <H2>{r.number}</H2>
                <Badge>{d.statuses[r.status] ?? r.status}</Badge>
                <P>{r.happened}</P>
                <P quiet>{`${d.severities[r.severity] ?? r.severity}, ${when(r.created_at)}`}</P>
              </View>
            </Card>)} />
        </>);
        const r = d as Report & Data;
        return (
          <Columns gap={space.m}>
            <P quiet>{`${r.number}: ${d.severities[r.severity] ?? r.severity}, from ${r.reporter?.name ?? 'staff'}, ${when(r.created_at)}, on ${r.page_path}`}</P>
            <View><Badge>{d.statuses[r.status] ?? r.status}</Badge></View>
            <Panel title="What happened">
              <P>{r.happened}</P>
              {r.expected ? <P>{`Expected: ${r.expected}`}</P> : null}
              {r.steps ? <P>{`Steps: ${r.steps}`}</P> : null}
              {r.fixed_in ? <P>{`Fixed in: ${r.fixed_in}`}</P> : null}
              {(r.screenshots ?? []).map((_, n) => <FileButton key={n} label={`Picture ${n + 1}`} path={`/staff/ops/bug-report/${r.id}/picture?n=${n}`} filename={`${r.number}-${n + 1}.png`} />)}
            </Panel>
            <Panel title="Last errors in the browser">
              {r.client_logs?.length ? r.client_logs.map((l, i) => <P key={i}>{`${when(l.at)}  ${l.kind}${l.status ? ` ${l.status}` : ''}: ${l.msg}`}</P>) : <P quiet>None were recorded.</P>}
            </Panel>
            {Object.keys(r.context ?? {}).length ? <Panel title="Browser"><Facts rows={Object.entries(r.context ?? {}).map(([k, v]) => [k, typeof v === 'object' ? JSON.stringify(v) : String(v)])} /></Panel> : null}
            {d.can_triage ? <Triage r={r} statuses={d.statuses} done={reload} /> : null}
          </Columns>
        );
      }}
    </OpsPage>
  );
}
