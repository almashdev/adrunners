import { go } from '../../../nav';
import { Button, Empty, Enter, Card, H2, P } from '../../../ui';
import { Text, View } from 'react-native';
import { space, type } from '../../../theme';
import { useTheme } from '../../../ui';
import { StaffGate } from '../StaffGate';
import { when } from '../words';
import { REVIEW_WORD } from './sales';
import { ActButton, Page, Small, useRead } from './shared';

interface Row { id: string; rating: number; body: string | null; status: 'published' | 'private' | 'hidden'; created_at: string; number: string; booking_id: string; business: string | null }

/** Every review, newest first. Low ones raise an alert on their own; Admin can publish or hide any of them. */
export function StaffReviews() {
  return <StaffGate path="/staff/reviews">{(me) => <Body admin={me.role === 'admin'} />}</StaffGate>;
}
function Body({ admin }: { admin: boolean }) {
  const { c } = useTheme();
  const { data, err, busy, reload } = useRead<{ average: number | null; count: number; rows: Row[] }>('reviews', {}, ['reviews']);
  const sub = data ? (data.count ? `${data.count} ${data.count === 1 ? 'review' : 'reviews'}, ${data.average} out of 5 on average.` : 'Reviews arrive after a slot is delivered.') : undefined;
  return (
    <Page title="Reviews" sub={sub} busy={busy} onRefresh={reload} err={err} loaded={!!data}>
      {data && data.rows.length === 0 ? <Empty title="No reviews yet." body="Delivered slots email the advertiser a link to rate it." /> : (data?.rows ?? []).map((r, i) => (
        <Enter key={r.id} index={i}>
          <Card>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.m }}>
              <H2>{r.business ?? r.number}</H2>
              <Text accessibilityLabel={`${r.rating} stars`} style={{ color: r.rating <= 3 ? c.bad : c.text, fontSize: type.body, fontWeight: '700' }}>{r.rating} / 5</Text>
            </View>
            {r.body ? <P>{r.body}</P> : null}
            <Small>{REVIEW_WORD[r.status]}, {when(r.created_at)}</Small>
            <Button kind="quiet" title={`Open ${r.number}`} onPress={() => go(`/staff/bookings/${r.booking_id}`)} />
            {admin ? <ActButton label={r.status === 'published' ? 'Hide' : 'Publish'} name="review_set" p={{ id: r.id, status: r.status === 'published' ? 'hidden' : 'published' }} onDone={reload} /> : null}
          </Card>
        </Enter>))}
    </Page>
  );
}
