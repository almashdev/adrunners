import { useState } from 'react';
import { longDate } from '../../api';
import { go } from '../../nav';
import { Button, Empty, H1, P, success } from '../../ui';
import type { RouteProps } from '../registry';
import { Loading, Page, Says, Section, useLoad, type Said } from '../account/controls';
import { res } from './native';

const TITLE = { offered: 'A place opened for you', claimed: 'You took this place', left: 'You gave this place back', waiting: 'You are in line', missed: 'This place is gone', closed: 'This place is gone' } as const;
/** Without the last full stop of "p.m.": every sentence that uses it ends with its own. */
export const untilWords = (iso: string) => new Date(iso).toLocaleString('en-CA', { timeZone: 'America/Toronto', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }).replace(/\.$/, '');

/** /waitlist/[token]: opened from the waitlist email. Take the place, or give it to the next in line. */
export function WaitlistScreen({ params }: RouteProps) {
  const token = params.token ?? '', m = useLoad(() => res.place(token), [token]), [ask, setAsk] = useState(false), [busy, setBusy] = useState(false), [said, setSaid] = useState<Said>(null), w = m.data;
  if (!w) return <Page>{m.error ? <><Empty title={m.missing ? 'That page was not found' : 'Something went wrong'} body={m.error} /><Button title={m.missing ? 'Contact us' : 'Try again'} onPress={() => (m.missing ? go('/contact') : m.load())} /></> : <Loading />}</Page>;
  async function leave() {
    if (!ask) { setAsk(true); return; }
    setBusy(true); const r = await res.leave(token); setBusy(false);
    setSaid({ kind: r.ok ? 'ok' : 'bad', text: r.ok ? r.data.message : r.error }); if (r.ok) { success(); m.load(); }
  }
  return (
    <Page reload={m.load} busy={m.busy}>
      <H1>{TITLE[w.status]}</H1>
      <Section title={`${w.area_name}, ${longDate(w.run_date)}`}>
        <P quiet>{w.industry_name}</P>
        {w.status === 'offered' ? <><P>{`We hold it until ${untilWords(w.hold_until!)} for you. Sending the request is free and books nothing.`}</P><Button title="Take this place" onPress={() => go(`/request?hold=${token}`)} /><Button kind="quiet" title={ask ? 'Yes, give it to the next business' : 'I do not need it any more'} busy={busy} onPress={leave} /></>
          : w.status === 'claimed' ? <P>Your request is in. The link to it is in your email.</P> : w.status === 'waiting' ? <P>We email you if a place opens.</P>
          : <><P>{`${w.status === 'left' ? 'It went to the next business in line.' : 'The time ran out, so it went to the next business in line.'} Other dates and areas are open.`}</P><Button title="See open dates" onPress={() => go(`/request?area=${w.area}`)} /></>}
        <Says said={said} />
      </Section>
    </Page>
  );
}
