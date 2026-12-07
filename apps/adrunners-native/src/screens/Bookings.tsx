import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, Text } from 'react-native';
import { longDate, money, type Booking, type Me } from '../api';
import { api } from '../session';
import { Card, Empty, Enter, H1, Note, P, Screen, Skeleton, useTheme } from '../ui';
import { HIT, space } from '../theme';

export const STATUS: Record<string, string> = { requested: 'Received', quoted: 'Quote ready', booked: 'Paid and booked', artwork_ok: 'Artwork approved', printed: 'Printed', delivered: 'Delivered', cancelled: 'Cancelled' };

/** What needs the advertiser next, in one line. */
export const nextStep = (b: Booking): string =>
  b.quote_open ? `Pay ${money(b.total_cents ?? 0)} to book the slot`
  : b.balance_cents > 0 ? `${money(b.balance_cents)} is still owed`
  : b.status === 'booked' && b.artwork_status === 'missing' ? 'Upload your artwork'
  : b.proof_status === 'sent' ? 'Check your proof'
  : '';

/** `open` gets the booking's request link key (its page is /my-request/<key>, native). */
export function Bookings({ open }: { open: (token: string) => void }) {
  const { c } = useTheme();
  const [me, setMe] = useState<Me | null>(null);
  const [rows, setRows] = useState<Booking[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => {
    const [m, b] = await Promise.all([api.me(), api.bookings()]);
    if (m.ok) setMe(m.data); else setErr(m.error);
    if (b.ok) { setRows(b.data.rows); if (m.ok) setErr(null); } else setErr(b.error);
  }, []);
  useEffect(() => { Promise.resolve().then(load); }, [load]);
  return (
    <Screen scroll={false}>
      <H1>{me?.name ? `Hi, ${me.name.split(' ')[0]}` : 'Your slots'}</H1>
      {err ? <Note kind="bad">{err}</Note> : null}
      {me && (me.quotes_open > 0 || me.artwork_missing > 0) ? <Note kind="warn">{[me.quotes_open ? `${me.quotes_open} quote${me.quotes_open === 1 ? '' : 's'} waiting for payment` : '', me.artwork_missing ? `${me.artwork_missing} slot${me.artwork_missing === 1 ? '' : 's'} need artwork` : ''].filter(Boolean).join(', ')}</Note> : null}
      {rows === null ? <Skeleton rows={4} /> : (
        <FlatList data={rows} keyExtractor={(r) => r.number} contentContainerStyle={{ gap: space.m }} refreshControl={<RefreshControl refreshing={false} onRefresh={load} />}
          ListEmptyComponent={<Empty title="No slots yet" body="Ask for a slot on adrunners.ca and it shows here with its quote, proof and run date." />}
          renderItem={({ item, index }) => (
            <Enter index={index}>
              <Pressable accessibilityRole="link" style={{ minHeight: HIT }} onPress={() => open(item.url.split('/').pop() ?? '')}>
                <Card>
                  <Text numberOfLines={2} style={{ fontSize: 16, fontWeight: '600', color: c.text }}>{item.slot_type}{item.area ? `, ${item.area}` : ''}</Text>
                  <P quiet>{item.number} · {STATUS[item.status] ?? item.status}{item.run_date ? ` · run ${longDate(item.run_date)}` : ''}</P>
                  {nextStep(item) ? <Note kind="warn">{nextStep(item)}</Note> : null}
                </Card>
              </Pressable>
            </Enter>
          )} />
      )}
    </Screen>
  );
}
