import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { stop } from '@almash/kit/time';
import { go } from '../../../nav';
import { StaffForm } from '../StaffForm';
import { Button, Columns, Field, P, Row, Said, Segmented } from '../../../ui';
import { space } from '../../../theme';
import type { RouteProps } from '../../registry';
import { staffApi } from '../session';
import { when } from '../words';
import { opsApi } from './native';
import { ActButton, OpsPage, Panel, Rows, Line } from './parts';

interface Program { draft: { version: number; body: string } | null; current: { version: number; body: string; published_at: string } | null; people: Array<{ id: string; name: string; doc_id: string | null; state: string; signed_at: string | null }> }
interface Row { audience: string; version: number; summary: string; published_at: string; accepted: number; starts_on?: string | null }

function Publish({ onDone }: { onDone: () => void }) {
  const [audience, setAudience] = useState<'advertiser' | 'staff' | 'distributor'>('advertiser');
  const [summary, setSummary] = useState('');
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ ok: boolean; m: string } | null>(null);
  return (
    <View style={{ gap: space.m }}>
      <Segmented label="Who it is for" value={audience} onChange={setAudience} options={[{ id: 'advertiser', label: 'Advertisers' }, { id: 'distributor', label: 'Distributors' }, { id: 'staff', label: 'Staff' }]} />
      <FieldBox hint={audience === 'distributor' ? 'Write the whole change: their email holds these words and the day the terms start.' : undefined} value={summary} onChange={setSummary} />
      {said ? <Said ok={said.ok}>{said.m}</Said> : null}
      <Button title="Publish and email everyone" busy={busy} disabled={summary.trim().length < 3}
        onPress={async () => { setBusy(true); setSaid(null); const r = await opsApi.termsPublish(audience, summary.trim()); setBusy(false); if (r.ok) { setSaid({ ok: true, m: r.data.message }); setSummary(''); onDone(); } else setSaid({ ok: false, m: r.error }); }} />
    </View>
  );
}
function FieldBox({ value, onChange, hint }: { hint?: string; value: string; onChange: (v: string) => void }) {
  return <Field label="What changed (they read this)" hint={hint} value={value} onChangeText={onChange} multiline numberOfLines={4} maxLength={600} />;
}

const STATE: Record<string, string> = { no_email: 'No email on file', next: 'Goes out in a few minutes', sent: 'Waiting for a signature', opened: 'Opened, not signed', part: 'Waiting for a signature', expired: 'The link ended', signed: 'Signed', withdrawn: 'Withdrawn' };
/** The program terms distributors sign (0220): a draft until an Admin publishes it. */
function ProgramPanel({ d, reload }: { d: Program; reload: () => void }) {
  const [sure, setSure] = useState(false), signed = d.people.filter((x) => x.state === 'signed').length;
  return (
    <Panel title="Program terms distributors sign">
      <P quiet>{d.current ? `Version ${d.current.version} counts since ${stop(when(d.current.published_at))} ${signed} of ${d.people.length} signed.` : 'Nothing is published yet, so nobody was asked to sign.'}</P>
      <StaffForm action="program_terms_save" send="Save the draft" initial={{ body: d.draft?.body ?? d.current?.body ?? '' }} onDone={reload} fields={[{ name: 'body', label: d.draft ? `Draft of version ${d.draft.version}` : 'Write the next version', kind: 'textarea', required: true, max: 20000 }]} />
      {d.draft ? (sure ? <ActButton kind="primary" name="program_terms_publish" label="Yes, publish and ask everyone to sign" p={{}} onDone={() => { setSure(false); reload(); }} />
        : <Button kind="quiet" title="Publish the saved draft" onPress={() => setSure(true)} />) : null}
      {d.people.map((x) => <Row key={x.id} title={x.name} detail={STATE[x.state] ?? x.state} onPress={() => go(x.doc_id ? `/staff/documents/${x.doc_id}` : `/staff/distributors/${x.id}`)} />)}
    </Panel>
  );
}

/** /staff/terms (Admin only): publish new terms. The advertisers or staff see a one-click pop-up and are emailed. */
export function StaffTerms({ path }: RouteProps) {
  const load = useCallback(async () => { const [r, p] = await Promise.all([staffApi.read<Row[]>('terms'), staffApi.read<Program>('program_terms')]); return r.ok && p.ok ? { ok: true as const, data: { rows: r.data, program: p.data } } : r.ok ? (p as typeof r & { ok: false }) : r; }, []);
  return (
    <OpsPage path={path.split('?')[0]!} title="Updated terms" sub="The one-click pop-up for advertisers and staff. Each agreement is logged with the version and the time." load={load}>
      {({ rows, program }, reload) => (
        <Columns gap={space.m}>
          <Panel title="Publish new terms"><Publish onDone={reload} /></Panel>
          <Rows rows={rows} empty="No versions yet." render={(r) => <Panel><Line sub={`${r.summary}. Published ${when(r.published_at).replace(/\.$/, '')}. ${r.audience === 'distributor' ? `Told by email${r.starts_on ? `, starts ${r.starts_on}` : ''}` : `Agreed ${r.accepted}`}`}>{`${r.audience === 'staff' ? 'Staff' : r.audience === 'distributor' ? 'Distributors' : 'Advertisers'}, version ${r.version}`}</Line></Panel>} />
          <ProgramPanel d={program} reload={reload} />
        </Columns>)}
    </OpsPage>
  );
}
