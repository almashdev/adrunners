import { go } from '../../../nav';
import { Empty, Enter, Row } from '../../../ui';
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
      {data?.some((a) => !a.read_at) ? <ActButton label="Mark all as read" name="alert_read" p={{}} onDone={reload} /> : null}
      {data && data.length === 0 ? <Empty title="No alerts yet." /> : (data ?? []).map((a, i) => (
        <Enter key={a.id} index={i}>
          <Row title={`${a.read_at ? '' : 'New: '}${a.title}`} detail={[a.body, a.tier === 'urgent' ? 'urgent' : null].filter(Boolean).join(', ')} trailing={when(a.created_at)} onPress={() => go(a.url)} />
        </Enter>))}
    </Page>
  );
}
