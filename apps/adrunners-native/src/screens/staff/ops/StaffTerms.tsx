import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { Button, Field, Note } from '../../../ui';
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
      <View style={{ flexDirection: 'row', gap: space.s }}>
        <Button kind={audience === 'advertiser' ? 'primary' : 'quiet'} title="Advertisers" onPress={() => setAudience('advertiser')} />
        <Button kind={audience === 'staff' ? 'primary' : 'quiet'} title="Staff" onPress={() => setAudience('staff')} />
      </View>
      <FieldBox value={summary} onChange={setSummary} />
      {summary.trim().length < 3 ? <Note kind="warn">Add what changed.</Note> : null}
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
        <View style={{ gap: space.m }}>
          <Panel title="Publish new terms"><Publish onDone={reload} /></Panel>
          <Rows rows={rows} empty="No versions yet." render={(r) => <Panel><Line sub={`${r.summary}. Published ${when(r.published_at)}. Agreed ${r.accepted}`}>{`${r.audience === 'staff' ? 'Staff' : 'Advertisers'}, version ${r.version}`}</Line></Panel>} />
        </View>)}
    </OpsPage>
  );
}
