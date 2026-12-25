import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { Button, Columns, Field, Note, Segmented } from '../../../ui';
import { space } from '../../../theme';
import type { RouteProps } from '../../registry';
import { staffApi } from '../session';
import { when } from '../words';
import { opsApi } from './native';
import { OpsPage, Panel, Rows, Line } from './parts';

interface Row { audience: string; version: number; summary: string; published_at: string; accepted: number }

function Publish({ onDone }: { onDone: () => void }) {
  const [audience, setAudience] = useState<'advertiser' | 'staff'>('advertiser');
  const [summary, setSummary] = useState('');
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ ok: boolean; m: string } | null>(null);
  return (
    <View style={{ gap: space.m }}>
      <Segmented label="Who it is for" value={audience} onChange={setAudience} options={[{ id: 'advertiser', label: 'Advertisers' }, { id: 'staff', label: 'Staff' }]} />
      <FieldBox value={summary} onChange={setSummary} />
      {said ? <Note kind={said.ok ? 'ok' : 'bad'}>{said.m}</Note> : null}
      <Button title="Publish and email everyone" busy={busy} disabled={summary.trim().length < 3}
        onPress={async () => { setBusy(true); setSaid(null); const r = await opsApi.termsPublish(audience, summary.trim()); setBusy(false); if (r.ok) { setSaid({ ok: true, m: r.data.message }); setSummary(''); onDone(); } else setSaid({ ok: false, m: r.error }); }} />
    </View>
  );
}
function FieldBox({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return <Field label="What changed (shown in the pop-up)" value={value} onChangeText={onChange} multiline numberOfLines={4} maxLength={600} />;
}

/** /staff/terms (Admin only): publish new terms. The advertisers or staff see a one-click pop-up and are emailed. */
export function StaffTerms({ path }: RouteProps) {
  const load = useCallback(() => staffApi.read<Row[]>('terms'), []);
  return (
    <OpsPage path={path.split('?')[0]!} title="Updated terms" sub="The one-click pop-up for advertisers and staff. Each agreement is logged with the version and the time." load={load}>
      {(rows, reload) => (
        <Columns gap={space.m}>
          <Panel title="Publish new terms"><Publish onDone={reload} /></Panel>
          <Rows rows={rows} empty="No versions yet." render={(r) => <Panel><Line sub={`${r.summary}. Published ${when(r.published_at).replace(/\.$/, '')}. Agreed ${r.accepted}`}>{`${r.audience === 'staff' ? 'Staff' : 'Advertisers'}, version ${r.version}`}</Line></Panel>} />
        </Columns>)}
    </OpsPage>
  );
}
