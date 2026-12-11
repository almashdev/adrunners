import { go } from '../../../nav';
import { Text, View } from 'react-native';
import { Button, Empty, Enter, Row, useTheme } from '../../../ui';
import { space, type } from '../../../theme';
import { StaffGate } from '../StaffGate';
import { UNANSWERED_WHAT, sortUnanswered, unansweredAction, waitWords } from './sales';
import { Page, useRead } from './shared';

interface Row { kind: 'lead' | 'text' | 'missed_call' | 'chat'; id: string; name: string; preview: string | null; waiting_since: string; minutes: number; late: boolean; url: string }

/** Every lead with no contact yet, every text with no reply and every missed call not called back, longest wait first. */
export function StaffUnanswered() {
  return <StaffGate path="/staff/unanswered">{() => <Body />}</StaffGate>;
}
function Body() {
  const { c } = useTheme();
  const { data, err, busy, reload } = useRead<{ rows: Row[]; late_after_minutes: number }>('unanswered', {}, ['leads', 'texts', 'calls', 'messages']);
  const rows = data ? sortUnanswered(data.rows) : [];
  const late = rows.filter((r) => r.late).length;
  return (
    <Page title="Unanswered" sub={data ? `A text or call is late after ${data.late_after_minutes} minutes. Chats and missed calls come first.` : undefined} busy={busy} onRefresh={reload} err={err} loaded={!!data}>
      <Text style={{ color: c.text, fontSize: type.body, fontWeight: '600' }}>{`${rows.length} waiting${late ? `, ${late} late` : ''}`}</Text>
      {rows.length === 0 ? <Empty title="Everyone has an answer." /> : rows.map((r, i) => (
        <Enter key={`${r.kind}-${r.id}`} index={i}>
          <View style={{ gap: space.xs }}>
            <Row title={r.name} detail={[UNANSWERED_WHAT[r.kind], r.preview].filter(Boolean).join(': ')} trailing={waitWords(r.minutes)} onPress={() => go(r.url)} />
            {r.late ? <Text style={{ color: c.bad, fontSize: type.small, fontWeight: '600' }}>Late</Text> : null}
            <Button kind="quiet" title={unansweredAction(r.kind)} onPress={() => go(r.url)} />
          </View>
        </Enter>))}
    </Page>
  );
}
