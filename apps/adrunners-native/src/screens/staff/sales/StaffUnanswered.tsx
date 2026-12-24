import { go } from '../../../nav';
import { Badge, Empty, Group, Row, type IconName } from '../../../ui';
import { StaffGate } from '../StaffGate';
import { UNANSWERED_WHAT, sortUnanswered, waitWords } from './sales';
import { Page, useRead } from './shared';

interface Waiting { kind: 'lead' | 'text' | 'missed_call' | 'chat'; id: string; name: string; preview: string | null; waiting_since: string; minutes: number; late: boolean; url: string }

const ICON: Record<Waiting['kind'], IconName> = { lead: 'user-plus', text: 'message-circle', missed_call: 'phone', chat: 'message-circle' };
/** Every lead with no contact yet, every text with no reply and every missed call not called back, longest wait first. */
export function StaffUnanswered() {
  return <StaffGate path="/staff/unanswered">{() => <Body />}</StaffGate>;
}
function Body() {
  const { data, err, busy, reload } = useRead<{ rows: Waiting[]; late_after_minutes: number }>('unanswered', {}, ['leads', 'texts', 'calls', 'messages']);
  const rows = data ? sortUnanswered(data.rows) : [];
  const late = rows.filter((r) => r.late).length;
  return (
    <Page title="Unanswered" sub={data ? `A text or call is late after ${data.late_after_minutes} minutes. Chats and missed calls come first.` : undefined} busy={busy} onRefresh={reload} err={err} loaded={!!data}>
      {rows.length === 0 ? <Empty icon="circle-check" title="Everyone has an answer." /> : (
        <Group title={`${rows.length} waiting${late ? `, ${late} late` : ''}`}>{rows.map((r, i) => (
          <Row key={`${r.kind}-${r.id}`} icon={ICON[r.kind]} title={r.name} detail={[UNANSWERED_WHAT[r.kind], r.preview].filter(Boolean).join(': ')} badge={<Badge kind={r.late ? 'bad' : 'quiet'}>{`${waitWords(r.minutes)}${r.late ? ', late' : ''}`}</Badge>} last={i === rows.length - 1} onPress={() => go(r.url)} />))}</Group>)}
    </Page>
  );
}
