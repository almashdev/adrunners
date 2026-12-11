import { useCallback } from 'react';
import { View } from 'react-native';
import { go } from '../../../nav';
import { Button, P } from '../../../ui';
import { space } from '../../../theme';
import type { RouteProps } from '../../registry';
import { staffApi } from '../session';
import { when } from '../words';
import { FILES } from './api';
import { FileButton, OpsPage, Panel, Rows } from './parts';
import { dollarsCents } from './util';

interface Row { id: string; status: string; amount_cents: number | null; reason: string | null; evidence_due_at: string | null; updated_at: string; number: string | null; booking_id: string | null }

/** /staff/disputes: card disputes from the payment provider, with the dispute kit as a PDF to send to the card provider. */
export function StaffDisputes({ path }: RouteProps) {
  const load = useCallback(() => staffApi.read<{ rows: Row[] }>('disputes'), []);
  return (
    <OpsPage path={path.split('?')[0]!} title="Card disputes" topics={['todos']} load={load}
      sub="Each dispute that needs an answer gets a To-do 7, 3 and 1 day before it is due. Print the kit and send it to the card provider.">
      {({ rows }) => (
        <View style={{ gap: space.m }}>
          <Rows rows={rows} empty="No card disputes. They appear here the moment the provider tells us." render={(d) => (
            <Panel title={`${d.number ?? 'Not matched'}: ${dollarsCents(d.amount_cents ?? 0)}`}>
              <P>{`${d.reason ?? ''}. ${d.status.replace(/_/g, ' ')}. Answer due ${when(d.evidence_due_at)}`}</P>
              {d.booking_id ? <Button kind="quiet" title="Open the slot booking" onPress={() => go(`/staff/bookings/${d.booking_id}`)} /> : null}
              <FileButton label="Download the kit (PDF)" path={FILES.disputeKit(d.id)} filename={`dispute-kit-${d.id}.pdf`} />
            </Panel>)} />
        </View>)}
    </OpsPage>
  );
}
