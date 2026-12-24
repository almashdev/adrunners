import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { go } from '../../nav';
import { Button, Card, Empty, Enter, H1, H2, Note, P, Pressy, Row, Screen, Skeleton, useTheme } from '../../ui';
import { space, type } from '../../theme';
import type { RouteProps } from '../registry';
import type { Desk, StaffMe } from './api';
import { useLive } from './live';
import { Fill } from './ops/parts';
import { staffApi, staffSignOut } from './session';
import { StaffBadge } from './StaffBadge';
import { StaffGate } from './StaffGate';
import { day } from './words';

// The staff home (the site's /staff Overview): what to do next, the coming runs with how full they are, then the last 30
// days. The server works out the words (src/features/mobile/staff-view.ts), so the app and the site always say the same.
function Overview({ me }: { me: StaffMe }) {
  const { c } = useTheme();
  const [d, setD] = useState<Desk | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => { const r = await staffApi.read<Desk>('desk'); if (r.ok) { setD(r.data); setErr(null); } else setErr(r.error); }, []);
  useEffect(() => { Promise.resolve().then(load); }, [load]);
  useLive(['bookings', 'leads', 'todos', 'runs', 'money', 'alerts', 'chat', 'phone'], load);
  if (!d) return <Screen><H1>Overview</H1>{err ? <><Note kind="bad">{err}</Note><Button title="Try again" onPress={load} /></> : <Skeleton rows={6} />}</Screen>;
  const week = d.runs.some((r) => r.this_week);
  return (
    <Screen>
      <H1>Overview</H1>
      <P quiet>What needs a person, most urgent first.</P>
      {err ? <Note kind="warn">Your list did not load this time. The page shows what loaded last.</Note> : null}
      <Card>
        <H2>Do this next</H2>
        {d.next.length === 0 ? <Empty title="Nothing is waiting for you" body="Good time to look at the runs with open slots." /> : d.next.map((x, i) => (
          <Enter key={`${x.url}-${x.title}`} index={i}>
            <Row title={x.title} detail={x.note} trailing={x.late ? 'Late' : undefined} onPress={() => go(x.url)} />
            {x.more_label && x.more_url ? <Button kind="quiet" title={x.more_label} onPress={() => go(x.more_url!)} /> : null}
          </Enter>))}
      </Card>
      <Card>
        <H2>{week ? "This week's runs" : 'Next runs'}</H2>
        {d.runs.length === 0 ? <P quiet>No runs are planned yet. They are planned each night.</P> : d.runs.slice(0, week ? 8 : 4).map((r) => (
          <Pressy key={r.id} role="link" label={`${r.area}, ${day(r.run_date)}, ${r.booked} of ${r.capacity} booked`} onPress={() => go(`/staff/runs/${r.id}`)}>
            <View style={{ gap: space.xs, paddingVertical: space.s, minHeight: 44 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.s }}><Text style={{ fontWeight: '600', color: c.text, fontSize: type.body, flexShrink: 1 }}>{r.area}, {day(r.run_date)}</Text><StaffBadge status={r.status} /></View>
              <Fill booked={r.booked} capacity={r.capacity} />
              {r.status === 'planned' && r.unready > 0 ? <Text style={{ color: c.text, fontSize: type.small, fontWeight: '600' }}>{`${r.unready} ${r.unready === 1 ? 'proof' : 'proofs'} to finish`}</Text> : null}
            </View>
          </Pressy>))}
        <Button kind="quiet" title="All runs" onPress={() => go('/staff/runs')} />
      </Card>
      <H2>Last 30 days</H2>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        {d.numbers.map((n) => (
          <View key={n.key} style={{ width: '48%' }}>
            <Pressy role="link" label={`${n.label}: ${n.text}. ${n.compare}`} onPress={() => go(n.url)}>
              <View style={{ borderWidth: 1, borderColor: c.line, backgroundColor: c.card, borderRadius: 12, padding: space.m, minHeight: 100 }}>
                <Text style={{ fontSize: type.small, color: c.text2 }}>{n.label}</Text>
                <Text style={{ fontSize: type.h1, fontWeight: '800', color: c.text }}>{n.text}</Text>
                <Text style={{ fontSize: type.small, color: c.text2 }}>{n.compare}</Text>
              </View>
            </Pressy>
          </View>))}
      </View>
      <P quiet>Signed in as {me.role_label}.</P>
      <Button kind="quiet" title="Sign out" onPress={staffSignOut} />
    </Screen>
  );
}

export function StaffHome({ path }: RouteProps) {
  return <StaffGate path={path}>{(me) => <Overview me={me} />}</StaffGate>;
}
