import { useState } from 'react';
import { Linking, View } from 'react-native';
import { stop } from '@almash/kit/time';
import { callTime } from '../../../dates';
import { go } from '../../../nav';
import { space } from '../../../theme';
import { Button, Fold, H3, KV, Note, P, Pair, Small } from '../../../ui';
import { ActForm } from '../ops/parts';
import { phoneShown } from '../words';
import { ActButton, Panel, useRead } from './shared';
import { salesApi } from './salesSession';

interface Call { id: string; kind: 'advertiser' | 'distributor'; name: string | null; phone: string | null; about: string | null; starts_at: string; over: boolean; status: 'booked' | 'cancelled' | 'done' | 'missed'; cancelled_by: 'them' | 'us' | null; number: string | null; url: string }
interface Calls { hours: { days: Record<string, [string, string]>; off: string[]; minutes: number }; can_set: boolean; calls: Call[] }
const WEEK = [['1', 'Monday'], ['2', 'Tuesday'], ['3', 'Wednesday'], ['4', 'Thursday'], ['5', 'Friday'], ['6', 'Saturday'], ['7', 'Sunday']] as const;
const outcome = (c: Call) => (c.status === 'done' ? 'You spoke' : c.status === 'missed' ? 'Nobody answered' : c.cancelled_by === 'us' ? 'Cancelled by us' : 'Cancelled by them');

/** The calls people booked, the next one first, and the weekly hours they pick from. The call goes out from the shared line. */
export function BookedCalls({ open }: { open?: string }) {
  const { data, err, reload } = useRead<Calls>('call_bookings', {}, ['calls']);
  const [said, setSaid] = useState<string | null>(null);
  if (!data) return err ? <Note kind="bad">{err}</Note> : null;
  const next = data.calls.filter((c) => c.status === 'booked').sort((a, b) => Number(b.id === open) - Number(a.id === open)), past = data.calls.filter((c) => c.status !== 'booked'), { hours } = data;
  async function call(id: string) {
    setSaid(null);
    const r = await salesApi.call('call', id);
    if (r.ok) Linking.openURL(r.data.url).catch(() => setSaid('The phone did not open. Try again.')); else setSaid(r.error);
  }
  return (
    <Panel title="Booked calls">
      {said ? <Note kind="bad">{said}</Note> : null}
      {next.length === 0 ? <P quiet>No call is booked. People pick a time from their request page, or from the link you send on a lead.</P> : next.map((c) => (
        <View key={c.id} style={{ gap: space.s, paddingVertical: space.s }}>
          <H3>{c.over ? `${stop(callTime(c.starts_at))} Say how it went` : callTime(c.starts_at)}</H3>
          <P>{[c.name ?? 'Somebody', c.number, phoneShown(c.phone)].filter(Boolean).join(', ')}</P>
          {c.kind === 'distributor' ? <Small>Wants to deliver for us</Small> : null}{c.about ? <Small>{c.about}</Small> : null}
          <Pair><Button icon="phone" title="Call" onPress={() => call(c.id)} /><Button kind="quiet" title="Open" onPress={() => go(c.url)} /></Pair>
          {c.over ? <Pair><ActButton label="We spoke" name="call_act" p={{ id: c.id, what: 'done' }} onDone={reload} /><ActButton label="Nobody answered" name="call_act" p={{ id: c.id, what: 'missed' }} onDone={reload} /></Pair>
            : <ActForm title="Cancel this call" action="call_act" extra={{ id: c.id, what: 'cancel' }} send="Cancel and tell them" onDone={reload} fields={[{ name: 'reason', label: 'Why (they read this)', required: true, max: 300 }]} />}
        </View>))}
      {past.length > 0 ? <Fold title={`Settled this week (${past.length})`}>{past.map((c) => <KV key={c.id} k={`${c.name ?? 'Somebody'}, ${callTime(c.starts_at)}`} v={outcome(c)} />)}</Fold> : null}
      {data.can_set ? <ActForm title="Hours when people can book" action="call_hours_set" send="Save the hours" onDone={reload}
        initial={{ ...Object.fromEntries(WEEK.flatMap(([d]) => [[`d${d}_from`, hours.days[d]?.[0] ?? ''], [`d${d}_to`, hours.days[d]?.[1] ?? '']])), minutes: String(hours.minutes), off: hours.off.join('\n') }}
        fields={[{ name: 'minutes', label: 'How long one call is', kind: 'select', required: true, hint: 'Toronto time. Leave a day empty for no calls that day; leave every day empty to switch booking off. Calls that are booked already stay.', options: ['15', '20', '30'].map((v) => ({ value: v, label: `${v} minutes` })) },
          ...WEEK.flatMap(([d, name]) => [{ name: `d${d}_from`, label: `${name} from (as 10:00)`, max: 5 }, { name: `d${d}_to`, label: `${name} to (as 16:00)`, max: 5 }]),
          { name: 'off', label: 'Days off (one on each line, as 2027-02-15)', kind: 'textarea', max: 1200 }]} /> : null}
    </Panel>
  );
}
