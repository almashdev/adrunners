import { useCallback, useEffect, useState } from 'react';
import { FlatList, RefreshControl, View } from 'react-native';
import { longDate, money, type Booking, type Me } from '../api';
import { api } from '../session';
import { useBack } from '../Offline';
import { go } from '../nav';
import { Badge, Button, Card, Empty, Enter, Failed, H1, H3, Icon, Note, P, Screen, Skeleton, useSides, useTheme, useWide, type Kind } from '../ui';
import { space } from '../theme';

export const STATUS: Record<string, string> = { requested: 'Received', quoted: 'Quote ready', booked: 'Paid and booked', artwork_ok: 'Artwork approved', printed: 'Printed', delivered: 'Delivered', cancelled: 'Cancelled' };
const TONE: Record<string, Kind | 'quiet'> = { quoted: 'warn', delivered: 'ok', cancelled: 'quiet', requested: 'quiet' };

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
  const { columns } = useWide();
  const side = useSides();
  const [me, setMe] = useState<Me | null>(null);
  const [rows, setRows] = useState<Booking[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pulling, setPulling] = useState(false);
  const load = useCallback(async () => {
    const [m, b] = await Promise.all([api.me(), api.bookings()]);
    if (m.ok) setMe(m.data);
    if (b.ok) { setRows(b.data.rows); setErr(null); } else setErr(b.error);
  }, []);
  useEffect(() => { Promise.resolve().then(load); }, [load]);
  useBack(load);
  const waits = me ? [me.quotes_open ? `${me.quotes_open} quote${me.quotes_open === 1 ? '' : 's'} waiting for payment` : '', me.artwork_missing ? `${me.artwork_missing} slot${me.artwork_missing === 1 ? ' needs' : 's need'} artwork` : ''].filter(Boolean).join(', ') : '';
  const head = (
    <View style={{ gap: space.m, paddingBottom: space.xs }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}><View style={{ flex: 1 }}><H1>{me?.name ? `Hi, ${me.name.split(' ')[0]}` : 'Your slots'}</H1></View><Button small icon="plus" title="New slot" onPress={() => go('/request')} /></View>
      {err && rows ? <Note kind="warn">{`${err} The list shows what loaded last.`}</Note> : null}
      {waits ? <Note kind="warn">{`${waits}.`}</Note> : null}
    </View>);
  if (rows === null) return <Screen>{head}{err ? <Failed text={err} onRetry={load} /> : <Skeleton cards={3} />}</Screen>;
  return (
    <Screen scroll={false} pad={false}>
      <FlatList key={columns} numColumns={columns} data={rows} keyExtractor={(r) => r.number} contentContainerStyle={{ gap: space.m, padding: space.l, paddingBottom: space.xl + side.bottom }} columnWrapperStyle={columns > 1 ? { gap: space.m } : undefined} ListHeaderComponent={head}
        refreshControl={<RefreshControl refreshing={pulling} tintColor={c.ink} colors={[c.ink]} progressBackgroundColor={c.card} onRefresh={async () => { setPulling(true); await load(); setPulling(false); }} />}
        ListEmptyComponent={<Empty icon="calendar-days" title="No slots yet" body="Ask for a slot and it shows here with its quote, proof and run date." action="Request a slot" onAction={() => go('/request')} />}
        renderItem={({ item, index }) => { const next = nextStep(item); return (
          <View style={{ flex: 1 / columns }}><Enter index={index}>
            <Card label={`${item.slot_type}${item.area ? `, ${item.area}` : ''}, ${STATUS[item.status] ?? item.status}${next ? `. ${next}` : ''}`} onPress={() => open(item.url.split('/').pop() ?? '')}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.m }}><Badge kind={TONE[item.status] ?? 'accent'}>{STATUS[item.status] ?? item.status}</Badge><Icon name="chevron-right" size={18} color={c.text2} /></View>
              <H3>{item.slot_type}{item.area ? `, ${item.area}` : ''}</H3>
              <P quiet>{item.number}{item.run_date ? `, run ${longDate(item.run_date)}` : ''}</P>
              {next ? <Note kind="warn">{next}</Note> : null}
            </Card>
          </Enter></View>); }} />
    </Screen>
  );
}
