import { useState } from 'react';
import { View } from 'react-native';
import { go } from '../../../nav';
import { Badge, Button, Card, Field, H2, Note, P, success } from '../../../ui';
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
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        {Object.entries(statuses).map(([k, label]) => <Button key={k} title={label} kind={status === k ? 'primary' : 'quiet'} onPress={() => setStatus(k)} />)}
      </View>
      <Field label="Notes" value={note} onChangeText={setNote} multiline maxLength={8000} />
      <Field label="Fixed in" value={fixed} onChangeText={setFixed} maxLength={40} />
      <Button title="Save" busy={busy} onPress={save} />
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
        if (!id) return (
          <Rows rows={d.reports ?? []} empty="No bug reports yet." render={(r) => (
            <Card onPress={() => go(`/staff/bug-reports?id=${r.id}`)}>
              <View style={{ gap: space.xs }}>
                <H2>{r.number}</H2>
                <Badge>{d.statuses[r.status] ?? r.status}</Badge>
                <P>{r.happened}</P>
                <P quiet>{`${d.severities[r.severity] ?? r.severity}, ${when(r.created_at)}`}</P>
              </View>
            </Card>)} />
        );
        const r = d as Report & Data;
        return (
          <View style={{ gap: space.m }}>
            <P quiet>{`${r.number}: ${d.severities[r.severity] ?? r.severity}, from ${r.reporter?.name ?? 'staff'}, ${when(r.created_at)}, on ${r.page_path}`}</P>
            <Badge>{d.statuses[r.status] ?? r.status}</Badge>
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
            <Panel title="Browser"><Facts rows={Object.entries(r.context ?? {}).map(([k, v]) => [k, typeof v === 'object' ? JSON.stringify(v) : String(v)])} /></Panel>
            {d.can_triage ? <Triage r={r} statuses={d.statuses} done={reload} /> : null}
          </View>
        );
      }}
    </OpsPage>
  );
}
