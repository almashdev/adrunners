import { useState } from 'react';
import { View } from 'react-native';
import { go } from '../../../nav';
import { Badge, Empty, Group, Row, Segmented } from '../../../ui';
import { staffApi } from '../session';
import { StaffGate } from '../StaffGate';
import { when } from '../words';
import { ActButton, Page, useRead } from './shared';

interface Alert { id: string; title: string; body: string | null; url: string; tier: string; created_at: string; read_at: string | null }

/** Alerts, newest first, in two tabs: Unread and All. Opening one marks it read; "Mark all as read" clears them. */
export function StaffAlerts() {
  return <StaffGate path="/staff/alerts">{() => <Body />}</StaffGate>;
}
function Body() {
  const { data, err, busy, reload } = useRead<Alert[]>('alerts', {}, ['alerts']);
  const [tab, setTab] = useState<'unread' | 'all'>('unread');
  const rows = data && (tab === 'all' ? data : data.filter((a) => !a.read_at));
  const open = async (a: Alert) => { go(a.url); if (!a.read_at) { await staffApi.act('alert_read', { id: a.id }); reload(); } };
  return (
    <Page title="Alerts" sub="Newest first." busy={busy} onRefresh={reload} err={err} loaded={!!data}>
      {data?.some((a) => !a.read_at) ? <View><ActButton label="Mark all as read" name="alert_read" p={{}} onDone={reload} /></View> : null}
      <Segmented label="Show" options={[{ id: 'unread', label: 'Unread' }, { id: 'all', label: 'All' }]} value={tab} onChange={setTab} />
      {rows && rows.length === 0 ? <Empty title={tab === 'all' ? 'No alerts yet.' : 'Nothing unread. You are up to date.'} /> : rows ? <Group>{rows.map((a, i) => (
        <Row key={a.id} icon={a.tier === 'urgent' ? 'circle-alert' : 'bell'} title={a.title} detail={[a.body?.replace(/\.$/, ''), when(a.created_at)].filter(Boolean).join(', ')} badge={a.read_at ? undefined : <Badge kind={a.tier === 'urgent' ? 'warn' : 'accent'}>New</Badge>} last={i === rows.length - 1} onPress={() => open(a)} />))}</Group> : null}
    </Page>
  );
}
