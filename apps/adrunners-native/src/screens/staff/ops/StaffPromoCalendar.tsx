import { useCallback } from 'react';
import { View } from 'react-native';
import { go } from '../../../nav';
import { Button, Fold, Note, P } from '../../../ui';
import { space } from '../../../theme';
import type { RouteProps } from '../../registry';
import type { FieldSpec } from '../form';
import { staffApi } from '../session';
import { queryOf } from '../sales/sales';
import { day } from '../words';
import { ActButton, ActForm, Line, OpsPage, Panel } from './parts';
import { dollarsCents } from './util';

interface Event { id: string; kind: 'sale' | 'event'; name: string; subject: string; message: string; send_on: string; percent_bp: number | null; max_off_cents: number | null; valid_days: number; status: 'waiting' | 'approved' | 'sent' | 'cancelled' | 'missed'; version: number; by: string | null; mine: boolean; approved_by: string | null; queued: number; chosen: number; text: string }
interface Calendar { hold: 'address' | 'mail_address' | null; cap_bp: number; people: number; run_news: { on: boolean; people: number }; greetings_on: boolean; greetings: Array<{ code: string; name: string; subject: string; send_on: string; text: string }>; events: Event[] }
const HOLD = { address: 'Nothing goes out until our own web address is set.', mail_address: 'Nothing goes out until our mailing address is typed in Settings.' } as const;
const STATE = { waiting: 'Waits for an Admin', approved: 'Approved', sent: 'Sent', cancelled: 'Cancelled', missed: 'Not approved in time' } as const;
const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;
const fields = (cap: number): FieldSpec[] => [
  { name: 'kind', label: 'Kind', kind: 'select', required: true, options: [{ value: 'sale', label: 'Sale' }, { value: 'event', label: 'Event' }] }, { name: 'name', label: 'Name, for us', required: true, max: 60, hint: 'Spring sale' },
  { name: 'send_on', label: 'Goes out on', kind: 'date', required: true }, { name: 'subject', label: 'Subject', required: true, max: 80 }, { name: 'message', label: 'Message', kind: 'textarea', required: true, max: 600 },
  { name: 'percent', label: `Percent off, ${cap / 100} at most`, kind: 'number', max: 6 }, { name: 'most', label: 'The most it takes off', kind: 'money', max: 8 }, { name: 'valid_days', label: 'Days the code works', kind: 'number', max: 2 }];

/** /staff/promo-calendar: the emails to many advertisers, by day. Sales and Admins plan; an Admin approves the exact words. */
export function StaffPromoCalendar({ path }: RouteProps) {
  const load = useCallback(() => staffApi.read<Calendar>('promo_calendar'), []), on = queryOf(path).on;
  return (
    <OpsPage path={path.split(/[?#]/)[0]!} title="Promo calendar" topics={['settings']} load={load} sub="Greetings, sales and events by email, each on its day. A sale or an event goes out only after an Admin approved it.">
      {(d, reload, me) => {
        const admin = me.role === 'admin', live = (e: Event) => e.status === 'waiting' || e.status === 'approved', coming = d.events.filter(live).sort((a, b) => Number(b.id === on) - Number(a.id === on)), past = d.events.filter((e) => !live(e)).reverse();
        const row = (e: Event) => (
          <View key={e.id} style={{ gap: space.s }}>
            <Line sub={`${STATE[e.status]}. ${e.percent_bp ? `${e.percent_bp / 100} percent off, up to ${dollarsCents(e.max_off_cents)}, for ${e.valid_days} days` : 'No discount'}. ${e.chosen ? `${e.queued} of ${people(e.chosen)} emailed` : e.status === 'sent' ? 'Nobody to email that day' : live(e) ? `Goes to ${people(d.people)}` : 'Nothing went out'}.${e.by ? ` Planned by ${e.by}.` : ''}${e.approved_by ? ` Approved by ${e.approved_by}.` : ''}`}>{`${day(e.send_on)}: ${e.name}`}</Line>
            <Fold title="See the email" open={e.id === on}><P>{e.text}</P></Fold>
            {admin && e.status === 'waiting' ? <ActButton kind="primary" label="Approve these words" name="promo_event_act" p={{ id: e.id, what: 'approve', version: String(e.version) }} confirm={`It goes out on ${day(e.send_on)} to everybody who agreed to offers.`} onDone={reload} /> : null}
            {live(e) ? <ActForm key={e.version} title="Change it" send="Save and ask again" action="promo_event_save" extra={{ id: e.id }} fields={fields(d.cap_bp)} onDone={reload}
              initial={{ kind: e.kind, name: e.name, send_on: e.send_on, subject: e.subject, message: e.message, percent: e.percent_bp ? String(e.percent_bp / 100) : '', most: e.max_off_cents ? String(e.max_off_cents / 100) : '', valid_days: String(e.valid_days) }} /> : null}
            {(admin || e.mine) && (live(e) || (e.status === 'sent' && e.queued < e.chosen)) ? <ActButton label="Cancel it" name="promo_event_act" p={{ id: e.id, what: 'cancel' }} confirm={`${e.name} does not go out.`} onDone={reload} /> : null}
          </View>);
        return (<>
          {d.hold ? <Note kind="warn">{HOLD[d.hold]}</Note> : null}
          <Panel title="Sales and events">{coming.length ? coming.map(row) : <P quiet>Nothing is planned.</P>}
            <ActForm title="Plan a sale or an event" send="Plan it" action="promo_event_save" fields={fields(d.cap_bp)} initial={{ kind: 'sale', valid_days: '14' }} onDone={reload} /></Panel>
          <Panel title="Greetings in the next 120 days">
            {d.greetings_on ? null : <P>The greetings are switched off.</P>}
            {d.greetings.length ? d.greetings.map((g) => <View key={g.code + g.send_on} style={{ gap: space.xs }}><Line sub={`${g.subject}. ${d.greetings_on ? `Goes to ${people(d.people)}.` : 'Off.'}`}>{`${day(g.send_on)}: ${g.name}`}</Line><Fold title="See the email"><P>{g.text}</P></Fold></View>) : <P quiet>No holiday is close.</P>}
          </Panel>
          <Panel title="New run dates by email"><P>{d.run_news.on ? `${people(d.run_news.people)} asked to hear about new dates and areas.` : 'Off. An Admin switches it on in Settings.'}</P>{admin && !d.run_news.on ? <Button kind="quiet" title="Open Settings" onPress={() => go('/staff/settings')} /> : null}</Panel>
          {past.length ? <Panel title="Last 60 days">{past.map(row)}</Panel> : null}
        </>);
      }}
    </OpsPage>
  );
}
