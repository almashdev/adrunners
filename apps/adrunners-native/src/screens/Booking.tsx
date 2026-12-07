import { useCallback, useEffect, useState } from 'react';
import { Linking, RefreshControl, ScrollView } from 'react-native';
import { longDate, money, type Booking as B } from '../api';
import { api } from '../session';
import { Button, Card, H1, Note, P, Screen, Skeleton } from '../ui';
import { nextStep, STATUS } from './Bookings';

const ART: Record<string, string> = { missing: 'Not received yet', received: 'Received, being checked', approved: 'Approved' };
// One slot booking. Paying, uploading artwork and approving the proof open the secure page on adrunners.ca (the link is the
// booking's own), so the card form and the file checks are the same everywhere.
export function Booking({ number }: { number: string }) {
  const [b, setB] = useState<B | null>(null); const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => { const r = await api.booking(number); if (r.ok) { setB(r.data); setErr(null); } else setErr(r.error); }, [number]);
  useEffect(() => { Promise.resolve().then(load); }, [load]);
  return (
    <ScrollView refreshControl={<RefreshControl refreshing={false} onRefresh={load} />}>
      <Screen scroll={false}>
        {err ? <Note kind="bad">{err}</Note> : null}
        {!b ? (err ? null : <Skeleton rows={3} />) : (<>
          <H1>{b.slot_type}{b.area ? `, ${b.area}` : ''}</H1>
          <P quiet>{b.number} · {STATUS[b.status] ?? b.status}</P>
          {nextStep(b) ? <Note kind="warn">{nextStep(b)}</Note> : null}
          <Card>
            {b.run_date ? <P>Run date: {longDate(b.run_date)}</P> : null}
            {b.quantity ? <P>Doors: {b.quantity.toLocaleString('en-CA')}</P> : null}
            {b.total_cents !== null ? <P>Total with HST: {money(b.total_cents)}{b.paid ? ' (paid)' : ''}</P> : null}
            <P>Artwork: {ART[b.artwork_status] ?? b.artwork_status}</P>
            {b.campaign ? <P quiet>Part of the campaign {b.campaign}</P> : null}
          </Card>
          <Button title={b.quote_open ? 'Pay for this slot' : 'Open this request'} onPress={() => Linking.openURL(b.url)} />
        </>)}
      </Screen>
    </ScrollView>
  );
}
