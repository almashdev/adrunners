import { useState } from 'react';
import { View } from 'react-native';
import { go } from '../../../nav';
import { Button, Note, P } from '../../../ui';
import { space } from '../../../theme';
import type { RouteProps } from '../../registry';
import { staffApi } from '../session';
import { opsApi } from './native';
import { OpsPage, Panel, Rows } from './parts';
import { blockingFirst } from './util';

interface Row { id: string; name: string; email: string | null; checks: Array<{ code: string; level: string; title: string; text: string }> }

function Remind({ id }: { id: string }) {
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ ok: boolean; m: string } | null>(null);
  return (
    <View style={{ gap: space.xs }}>
      <Button kind="quiet" title="Email a reminder" busy={busy} onPress={async () => { setBusy(true); const r = await opsApi.dataCheckRemind(id); setBusy(false); setSaid(r.ok ? { ok: true, m: r.data.message } : { ok: false, m: r.error }); }} />
      {said ? <Note kind={said.ok ? 'ok' : 'bad'}>{said.m}</Note> : null}
    </View>
  );
}

/** /staff/data-checks: advertisers with a detail to fix. A blocking one stops the run going on; a reminder email names what to fix, once a day at most. */
export function StaffDataChecks({ path }: RouteProps) {
  return (
    <OpsPage path={path.split('?')[0]!} title="Details to fix" sub="Advertisers see these as a pop-up in their account and fix them there. Blocking ones are shown first." topics={['bookings']}
      load={async () => { const r = await staffApi.read<{ advertisers: Row[] }>('data_checks'); return r; }}>
      {({ advertisers }) => (
        <Rows rows={blockingFirst(advertisers)} empty="Nothing to fix. Every advertiser has the details we need." render={(a) => (
          <Panel title={a.name}>
            {a.checks.map((c) => <P key={c.code}>{`${c.title}${c.level === 'blocking' ? ' (blocking)' : ''}: ${c.text}`}</P>)}
            <Button kind="quiet" title="View as the advertiser" onPress={() => go(`/staff/advertisers/${a.id}`)} />
            {a.email ? <Remind id={a.id} /> : null}
          </Panel>)} />)}
    </OpsPage>
  );
}
