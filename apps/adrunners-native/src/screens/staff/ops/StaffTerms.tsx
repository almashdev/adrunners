import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { Button, Columns, Field, Said, Segmented } from '../../../ui';
import { space } from '../../../theme';
import type { RouteProps } from '../../registry';
import { staffApi } from '../session';
import { when } from '../words';
import { opsApi } from './native';
import { OpsPage, Panel, Rows, Line } from './parts';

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

/** /staff/terms (Admin only): publish new terms. The advertisers or staff see a one-click pop-up and are emailed. */
export function StaffTerms({ path }: RouteProps) {
  const load = useCallback(() => staffApi.read<Row[]>('terms'), []);
  return (
    <OpsPage path={path.split('?')[0]!} title="Updated terms" sub="The one-click pop-up for advertisers and staff. Each agreement is logged with the version and the time." load={load}>
      {(rows, reload) => (
        <Columns gap={space.m}>
          <Panel title="Publish new terms"><Publish onDone={reload} /></Panel>
          <Rows rows={rows} empty="No versions yet." render={(r) => <Panel><Line sub={`${r.summary}. Published ${when(r.published_at).replace(/\.$/, '')}. ${r.audience === 'distributor' ? `Told by email${r.starts_on ? `, starts ${r.starts_on}` : ''}` : `Agreed ${r.accepted}`}`}>{`${r.audience === 'staff' ? 'Staff' : r.audience === 'distributor' ? 'Distributors' : 'Advertisers'}, version ${r.version}`}</Line></Panel>} />
        </Columns>)}
    </OpsPage>
  );
}
