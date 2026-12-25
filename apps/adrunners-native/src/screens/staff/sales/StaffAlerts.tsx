import { View } from 'react-native';
import { go } from '../../../nav';
import { Badge, Empty, Group, Row } from '../../../ui';
import { StaffGate } from '../StaffGate';
import { when } from '../words';
import { ActButton, Page, useRead } from './shared';

interface Alert { id: string; title: string; body: string | null; url: string; tier: string; created_at: string; read_at: string | null }

/** Alerts, newest first; unread ones lead and "Mark all as read" clears them. */
export function StaffAlerts() {
  return <StaffGate path="/staff/alerts">{() => <Body />}</StaffGate>;
}
function Body() {
  const { data, err, busy, reload } = useRead<Alert[]>('alerts', {}, ['alerts']);
  return (
    <Page title="Alerts" sub="Newest first." busy={busy} onRefresh={reload} err={err} loaded={!!data}>
      {data?.some((a) => !a.read_at) ? <View><ActButton label="Mark all as read" name="alert_read" p={{}} onDone={reload} /></View> : null}
      {data && data.length === 0 ? <Empty title="No alerts yet." /> : data ? <Group>{data.map((a, i) => (
        <Row key={a.id} icon={a.tier === 'urgent' ? 'circle-alert' : 'bell'} title={a.title} detail={[a.body, when(a.created_at)].filter(Boolean).join(', ')} badge={a.read_at ? undefined : <Badge kind={a.tier === 'urgent' ? 'warn' : 'accent'}>New</Badge>} last={i === data.length - 1} onPress={() => go(a.url)} />))}</Group> : null}
    </Page>
  );
}
