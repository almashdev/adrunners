import { useState } from 'react';
import { View } from 'react-native';
import { go } from '../../../nav';
import { Button, Columns, H2, H3, Note, P } from '../../../ui';
import { space } from '../../../theme';
import type { RouteProps } from '../../registry';
import { staffApi } from '../session';
import { opsApi } from './native';
import { ActButton, ActForm, OpsPage, Panel, Rows } from './parts';
import { blockingFirst } from './util';

/** One open data check, as the database's app.data_issues_of returns it (REQ-029, kit data-checks). */
export interface Issue { key: string; severity: string; label: string; message: string; fix: string }
interface Row { id: string; name: string; email: string | null; issues: Issue[] }
const issuesOf = (v: unknown): Issue[] => (Array.isArray(v) ? (v as Issue[]).filter((i) => i && typeof i.key === 'string') : []);

function Remind({ id, subject }: { id: string; subject: 'advertiser' | 'distributor' }) {
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ ok: boolean; m: string } | null>(null);
  return (
    <View style={{ gap: space.xs }}>
      <Button kind="quiet" title="Email a reminder" busy={busy} onPress={async () => { setBusy(true); const r = await opsApi.dataCheckRemind(id, subject); setBusy(false); setSaid(r.ok ? { ok: true, m: r.data.message } : { ok: false, m: r.error }); }} />
      {said ? <Note kind={said.ok ? 'ok' : 'bad'}>{said.m}</Note> : null}
    </View>
  );
}

/** The site's pop-up as a card: each issue and its fix; a warning is put off or marked correct with the reason. */
export function DataCheckCard({ issues, subject, id, canRemind, reload }: { issues: unknown; subject: 'advertiser' | 'distributor'; id: string; canRemind: boolean; reload: () => void }) {
  const list = issuesOf(issues);
  if (!list.length) return null;
  return (
    <Panel title={list.some((i) => i.severity === 'blocking') ? 'Fix before going on' : 'Please check'}>
      {list.map((i) => (
        <View key={i.key} style={{ gap: space.xs }}>
          <P>{`${i.severity === 'blocking' ? 'Must fix: ' : ''}${i.message}`}</P>
          {i.fix ? <P quiet>{i.fix}</P> : null}
          {i.severity === 'blocking' ? null : (<>
            <ActButton label="Remind me later" name="data_check_answer" p={{ key: i.key, subject_id: id, answer: 'later' }} onDone={reload} />
            <ActForm title="It is correct" action="data_check_answer" extra={{ key: i.key, subject_id: id, answer: 'correct' }} fields={[{ name: 'reason', label: 'Why it is correct', required: true, max: 300 }]} onDone={reload} />
          </>)}
        </View>))}
      {canRemind ? <Remind id={id} subject={subject} /> : null}
    </Panel>
  );
}

/** /staff/data-checks: advertisers and distributors with a detail to fix. A blocking one stops the work; a reminder email names what to fix, once a day at most. */
export function StaffDataChecks({ path }: RouteProps) {
  return (
    <OpsPage path={path.split('?')[0]!} title="Details to fix" sub="Advertisers see these as a pop-up in their account and fix them there. Distributors fix theirs by replying to the reminder. Blocking ones are shown first." topics={['bookings']}
      load={async () => { const r = await staffApi.read<{ advertisers: Row[]; distributors?: Row[] }>('data_checks'); return r; }}>
      {({ advertisers, distributors = [] }, reload, me) => (
        <Columns gap={space.m}>
          <H2>{`Advertisers (${advertisers.length})`}</H2>
          <Rows rows={blockingFirst(advertisers)} empty="Every advertiser has the details we need." render={(a) => (
            <View style={{ gap: space.s }}>
              <H3>{a.name}</H3>
              <DataCheckCard issues={a.issues} subject="advertiser" id={a.id} canRemind={!!a.email} reload={reload} />
              <Button kind="quiet" title="Open the record" onPress={() => go(`/staff/advertisers/${a.id}`)} />
            </View>)} />
          <H2>{`Distributors (${distributors.length})`}</H2>
          <Rows rows={blockingFirst(distributors)} empty="Every distributor can be reached and paid." render={(a) => (
            <View style={{ gap: space.s }}>
              <H3>{a.name}</H3>
              <DataCheckCard issues={a.issues} subject="distributor" id={a.id} canRemind={!!a.email} reload={reload} />
              {me.role === 'sales' ? null : <Button kind="quiet" title="Open the record" onPress={() => go(`/staff/distributors/${a.id}`)} />}
            </View>)} />
        </Columns>)}
    </OpsPage>
  );
}
