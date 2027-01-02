import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { go } from '../../nav';
import { Badge, Button, Card, Columns, Empty, Enter, Failed, H2, Note, P, Pressy, Queues, Row, Screen, Skeleton, TodayHead, useTheme, type IconName } from '../../ui';
import { space, type } from '../../theme';
import type { RouteProps } from '../registry';
import type { Desk, StaffMe } from './api';
import { useLive } from './live';
import { Fill } from './ops/parts';
import { dropFiles } from '../../uploads';
import { staffApi, staffSignOut } from './session';
import { StaffBadge } from './StaffBadge';
import { StaffGate } from './StaffGate';
import { day } from './words';

const ICON: Record<string, IconName> = { todos: 'list-todo', bookings: 'calendar-days', leads: 'users', approvals: 'circle-check', unanswered: 'mail', bills: 'receipt', chat: 'message-circle', inbox: 'inbox', print: 'printer', distributors: 'truck', incidents: 'triangle-alert', disputes: 'credit-card', alerts: 'bell' };

// The staff home (the site's /staff Overview): the queues, what is late, what to do next, the coming runs
// with how full they are, then the last 30 days. The server works out the words (src/features/mobile/staff-view.ts), so the app and the site always say the same.
function Overview({ me }: { me: StaffMe }) {
  const { c } = useTheme();
  const [d, setD] = useState<Desk | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => { const r = await staffApi.read<Desk>('desk'); if (r.ok) { setD(r.data); setErr(null); } else setErr(r.error); }, []);
  useEffect(() => { Promise.resolve().then(load); }, [load]);
  useLive(['bookings', 'leads', 'todos', 'runs', 'money', 'alerts', 'chat', 'phone'], load);
  if (!d) return <Screen><TodayHead eyebrow={me.role_label} title="Overview" />{err ? <Failed text={err} onRetry={load} /> : <Skeleton rows={6} />}</Screen>;
  const week = d.runs.some((r) => r.this_week);
  const late = (d.late ?? []).filter((x) => x.label && x.url);
  return (
    <Screen onRefresh={load}>
      <TodayHead eyebrow={d.head?.eyebrow ?? me.role_label} title="Overview" lead={d.head?.lead ?? 'What needs a person, most urgent first.'} actions={d.head?.actions.map((a) => ({ label: a.label, onPress: () => go(a.href) }))}
        tiles={d.head?.queues.map((q) => ({ label: q.label, value: q.n, note: q.note, urgent: q.urgent, icon: ICON[q.key], onPress: () => go(q.href) }))} />
      {err ? <Note kind="warn">Your list did not load this time. The page shows what loaded last.</Note> : null}
      {late.length ? <><H2>Late or not paid</H2><Queues tiles={late.map((x) => ({ label: x.label!, value: x.n, note: x.text, urgent: true, onPress: () => go(x.url!) }))} /></> : null}
      <Columns>
      <Card>
        <H2>Do this next</H2>
        {d.next.length === 0 ? <Empty title="Nothing is waiting for you" body="Good time to look at the runs with open slots." /> : d.next.map((x, i) => (
          <Enter key={`${x.url}-${x.title}`} index={i}>
            <Row title={x.title} detail={x.note} badge={x.late ? <Badge kind="bad">Late</Badge> : undefined} onPress={() => go(x.url)} />
            {x.more_label && x.more_url ? <View style={{ paddingVertical: space.s + 2 }}><Button kind="quiet" title={x.more_label} onPress={() => go(x.more_url!)} /></View> : null}
          </Enter>))}
      </Card>
      {d.days?.map((x) => (
        <Card key={x.title}>
          <H2>{x.title}</H2>
          {x.sections.length === 0 ? <P quiet>Nothing starts or ends.</P> : x.sections.map((s) => (
            <View key={s.title}><P quiet>{s.title}</P>{s.items.map((r) => <Row key={r.id} title={r.title} detail={`${r.who}. ${[r.line, r.state].filter(Boolean).join('. ')}`} onPress={() => go(r.url)} />)}</View>))}
        </Card>))}
      <Card>
        <H2>{week ? "This week's runs" : 'Next runs'}</H2>
        {d.runs.length === 0 ? <P quiet>No runs are planned yet. They are planned each night.</P> : d.runs.slice(0, week ? 8 : 4).map((r) => (
          <Pressy key={r.id} role="link" label={`${r.area}, ${day(r.run_date)}, ${r.booked} of ${r.capacity} booked`} onPress={() => go(`/staff/runs/${r.id}`)}>
            <View style={{ gap: space.xs, paddingVertical: space.s, minHeight: 44 }}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: space.s }}><Text style={{ fontWeight: '600', color: c.text, fontSize: type.body, flexShrink: 1 }}>{r.area}, {day(r.run_date)}</Text><StaffBadge status={r.status} /></View>
              <Fill booked={r.booked} capacity={r.capacity} />
              {r.status === 'planned' && r.unready > 0 ? <Text style={{ color: c.text, fontSize: type.small, fontWeight: '600' }}>{`${r.unready} ${r.unready === 1 ? 'proof' : 'proofs'} to finish`}</Text> : null}
            </View>
          </Pressy>))}
        <Button kind="quiet" title="All runs" onPress={() => go('/staff/runs')} />
      </Card>
      </Columns>
      <H2>Last 30 days</H2>
      <Queues tiles={d.numbers.map((n) => ({ label: n.label, value: n.text, note: n.compare, onPress: () => go(n.url) }))} />
      <P quiet>Signed in as {me.role_label}.</P>
      <Button kind="quiet" title="Sign out" onPress={() => dropFiles('staff').then(staffSignOut)} />
    </Screen>
  );
}

export function StaffHome({ path }: RouteProps) {
  return <StaffGate path={path}>{(me) => <Overview me={me} />}</StaffGate>;
}
