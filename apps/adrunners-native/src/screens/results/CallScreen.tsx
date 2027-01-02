import { clockTo, isoDay } from '@almash/kit/time';
import { useState } from 'react';
import { Linking } from 'react-native';
import { BRAND } from '../../brand';
import { callTime, weekDay } from '../../dates';
import { go } from '../../nav';
import { Button, Empty, Field, H1, P, success } from '../../ui';
import type { RouteProps } from '../registry';
import { Chips, Loading, Page, Says, Section, useLoad, type Said } from '../account/controls';
import { slotsByDay } from './model';
import { res } from './native';

/** /call/[token]: pick when we call, change it or cancel it. Opened from a request or from an email. */
export function CallScreen({ params }: RouteProps) {
  const token = params.token ?? '', m = useLoad(() => res.call(token), [token]), p = m.data;
  const [day, setDay] = useState(''), [at, setAt] = useState(''), [phone, setPhone] = useState(''), [about, setAbout] = useState('');
  const [change, setChange] = useState(false), [sure, setSure] = useState(false), [busy, setBusy] = useState(false), [said, setSaid] = useState<Said>(null);
  if (!p) return <Page>{m.error ? <><Empty title={m.missing ? 'That page was not found' : 'Something went wrong'} body={m.error} /><Button title={m.missing ? 'Contact us' : 'Try again'} onPress={() => (m.missing ? go('/contact') : m.load())} /></> : <Loading />}</Page>;
  const days = slotsByDay(p.slots, isoDay), on = days.find((d) => d.day === day) ?? days[0];
  async function send(b: { at?: string; phone?: string; about?: string; do?: 'cancel' }) {
    setBusy(true); const r = await res.callDo(token, b); setBusy(false); setSure(false);
    setSaid({ kind: r.ok ? 'ok' : 'bad', text: r.ok ? r.data.message : r.error });
    if (r.ok) { success(); setChange(false); setAt(''); }
    m.load();
  }
  return (
    <Page reload={m.load} busy={m.busy}>
      <H1>{p.call ? 'Your call is booked' : 'Pick a time for a call'}</H1>
      {p.call && !change ? (
        <Section title={callTime(p.call.starts_at)}>
          <P quiet>{`Toronto time. We call the number that ends in ${p.phone_end}${p.number ? ` about request ${p.number}` : ''}.`}</P>
          <Says said={said} />
          <Button title="Add to calendar" onPress={() => Linking.openURL(`${BRAND.site}/call/${token}/calendar`).catch(() => setSaid({ kind: 'bad', text: 'The calendar did not open. Try again.' }))} />
          <Button kind="quiet" title="Change the time" onPress={() => setChange(true)} />
          <Button kind="quiet" title={sure ? 'Yes, cancel the call' : 'Cancel the call'} busy={busy} onPress={() => (sure ? send({ do: 'cancel' }) : setSure(true))} />
        </Section>
      ) : !p.open ? <Section><P>This request is closed, so there is nothing to talk about here. Send us a new one and we call you about it.</P><Says said={said} /></Section>
        : !on ? <Section><P>Every time is taken right now. Look again tomorrow, or reply to our email and we set a time together.</P></Section> : (
        <Section>
          <P>{p.kind === 'distributor' ? 'A person in Operations calls you about delivering for us.' : 'A person on our team calls you about your flyers, your area and the price.'}</P>
          <Chips label="1. Pick a day" value={on.day} onChange={(v) => { setDay(v); setAt(''); }} options={days.map((d) => ({ id: d.day, label: weekDay(d.day) }))} />
          <Chips label={`2. Pick a time (Toronto time, ${p.minutes} minutes)`} value={at} onChange={setAt} options={on.slots.map((s) => ({ id: s, label: clockTo(s) }))} />
          <Field label="3. The number we call" value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" maxLength={32} hint={p.phone_end ? `Leave it empty and we call the number that ends in ${p.phone_end}.` : undefined} />
          <Field label="What is it about? (you can leave it empty)" value={about} onChangeText={setAbout} multiline maxLength={500} />
          <Says said={said} />
          <Button title={p.call ? 'Move the call' : 'Book the call'} busy={busy} onPress={() => (!at ? setSaid({ kind: 'bad', text: 'Pick a time first.' }) : !phone.trim() && !p.phone_end ? setSaid({ kind: 'bad', text: 'Add the number we call.' }) : send({ at, phone: phone.trim() || undefined, about: about.trim() || undefined }))} />
          {p.call ? <Button kind="quiet" title="Keep the time I have" onPress={() => setChange(false)} /> : null}
        </Section>)}
    </Page>
  );
}
