import { useCallback } from 'react';
import { View } from 'react-native';
import { go } from '../../../nav';
import { Button, Columns, P } from '../../../ui';
import { space } from '../../../theme';
import type { RouteProps } from '../../registry';
import { staffApi } from '../session';
import { when } from '../words';
import { ActButton, ActForm, Line, OpsPage, Panel, Rows, StaffBadge } from './parts';
import { dollarsCents, EV_STATE, EV_WORD, KIND_FEE } from './util';

interface Fee { id: string; number: string; booking_id: string; business: string | null; kind: string; amount_cents: number; evidence_state: string; override_reason: string | null; created_at: string;
  evidence: Array<{ kind: string; auto: boolean; note: string | null; at: string; by: string | null }> }

/** /staff/evidence: every fee with its evidence. A fee without proof waits for Finance; an Admin may let it through with a reason. */
export function StaffEvidence({ path }: RouteProps) {
  const load = useCallback(() => staffApi.read<{ rows: Fee[] }>('evidence'), []);
  return (
    <OpsPage path={path.split('?')[0]!} title="Fee evidence" topics={['todos']} load={load}
      sub="Each fee needs proof the advertiser agreed to it. The signed terms, the quote or request, the payment and the artwork are added by themselves. A fee with no proof waits here.">
      {({ rows }, reload, me) => (
        <Columns gap={space.m}>
          <Button kind="quiet" title="Card disputes and the dispute kit" onPress={() => go('/staff/disputes')} />
          <Rows rows={rows} empty="No fees yet. Late-booking fees and the part kept on a cancellation appear here." render={(f) => (
            <Panel title={`${f.number}, ${KIND_FEE[f.kind] ?? f.kind} ${dollarsCents(f.amount_cents)}`}>
              <Line sub={`${f.business ?? ''} ${when(f.created_at)}`}>{f.business ?? f.number}</Line>
              <View style={{ flexDirection: 'row' }}><StaffBadge status={EV_STATE[f.evidence_state] ?? f.evidence_state} /></View>
              <P quiet>{f.evidence_state === 'blocked' ? 'Waiting for evidence' : f.evidence_state === 'override' ? `Let through: ${f.override_reason}` : 'Has evidence'}</P>
              {f.evidence.map((e, i) => <P key={i} quiet>{`${EV_WORD[e.kind] ?? e.kind}${e.note ? `: ${e.note}` : ''}${e.auto ? '' : e.by ? ` (${e.by})` : ''}`}</P>)}
              <Button kind="quiet" title="Open the slot booking" onPress={() => go(`/staff/bookings/${f.booking_id}`)} />
              <ActButton label="Check again" name="fee_evidence_act" p={{ what: 'check', id: f.id }} onDone={reload} />
              <ActForm title="Add a note" action="fee_evidence_act" extra={{ what: 'note', id: f.id }} fields={[{ name: 'note', label: 'What is the evidence', required: true, max: 1000 }]} onDone={reload} />
              {f.evidence_state === 'blocked' && me.role === 'admin' ? <ActForm title="Let it through" action="fee_evidence_act" extra={{ what: 'override', id: f.id }} fields={[{ name: 'note', label: 'Reason', required: true, max: 300 }]} onDone={reload} /> : null}
            </Panel>)} />
        </Columns>)}
    </OpsPage>
  );
}
