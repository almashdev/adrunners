import { useState } from 'react';
import { go } from '../../nav';
import { Button, Empty, Field, H1, P, success } from '../../ui';
import type { RouteProps } from '../registry';
import { Check, Loading, MultiChips, Page, Says, Section, useLoad, type Said } from '../account/controls';
import { EMAIL, queryOf } from '../account/util';
import { res } from './native';
import type { RunNews } from './model';

/** /run-news: ask for an email when a new date opens. /run-news/[key], from that email: confirm, change or stop. */
export function RunNewsScreen({ path, params }: RouteProps) {
  const key = params.key, m = useLoad(() => res.runNews(key), [key]), d = m.data;
  if (!d) return <Page>{m.error ? <Empty title={m.missing ? 'That link does not work any more' : 'Something went wrong'} body={m.error} action={m.missing ? 'Ask again' : 'Try again'} onAction={() => (m.missing ? go('/run-news') : m.load())} /> : <Loading />}</Page>;
  const title = !key ? 'New run dates by email' : d.state === 'asked' ? 'Is this right?' : d.state === 'on' ? 'You hear about new dates' : 'These emails are off';
  return (
    <Page narrow reload={m.load}>
      <H1>{title}</H1>
      {!key && !d.open ? <Section><P>These emails are not open yet. Write to us and we tell you the next dates.</P><Button title="Contact us" onPress={() => go('/contact')} /></Section>
        : <Form key={d.state} d={d} link={key} start={d.areas ?? [queryOf(path).area].filter((a): a is string => d.options.some((o) => o.id === a))} onDone={m.load} />}
    </Page>
  );
}

function Form({ d, link, start, onDone }: { d: RunNews; link?: string; start: string[]; onDone: () => void }) {
  const [areas, setAreas] = useState(start), [fresh, setFresh] = useState(!!d.new_areas), [email, setEmail] = useState(''), [busy, setBusy] = useState(''), [said, setSaid] = useState<Said>(null);
  async function send(what: 'save' | 'stop') {
    const need = what === 'stop' ? '' : !areas.length && !fresh ? 'Pick an area, or new areas.' : !link && !EMAIL.test(email.trim()) ? 'Add a valid email address.' : '';
    if (need) return setSaid({ kind: 'bad', text: need });
    setBusy(what); const r = await res.runNewsSave(link, { areas, new_areas: fresh, ...(link ? { what } : { email: email.trim() }) }); setBusy('');
    setSaid(r.ok ? { kind: 'ok', text: r.data.message } : { kind: 'bad', text: r.error });
    if (r.ok) { success(); if (link) onDone(); }
  }
  if (said?.kind === 'ok' && !link) return <Section><Says said={said} /></Section>;
  return (
    <Section title="Tell me about">
      {d.email ? <P quiet>{`The emails go to ${d.email}, at most one a day.`}</P> : null}
      <MultiChips label="Areas" options={d.options} values={areas} onChange={setAreas} />
      <Check label="New areas" value={fresh} onChange={setFresh} />
      {link ? null : <><Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" maxLength={254} /><P quiet>We send you a link to confirm. After that you get one email when new dates open, at most one a day. Every email has a link that stops them.</P></>}
      <Says said={said} />
      <Button title={!link ? 'Email me new dates' : d.state === 'asked' ? 'Confirm' : d.state === 'off' ? 'Start these emails' : 'Save'} busy={busy === 'save'} onPress={() => send('save')} />
      {link && d.on ? <Button kind="quiet" title="Stop these emails" busy={busy === 'stop'} onPress={() => send('stop')} /> : null}
    </Section>
  );
}
