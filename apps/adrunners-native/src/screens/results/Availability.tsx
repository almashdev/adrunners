import { useState } from 'react';
import { Button, Note, P, success } from '../../ui';
import { Says, Section, type Said } from '../account/controls';
import type { RequestOptions, RunOpt } from '../account/api';
import { EMAIL } from '../account/util';
import { longDate } from '../../api';
import { isFull, isTaken, otherOptions } from './model';
import { res } from './native';

/** Shown as soon as a run has no room for this business: why, what is available instead, and the waitlist. */
export function Availability({ o, area, run, industry, who, hold, onPick }: { o: RequestOptions; area?: RequestOptions['areas'][number]; run?: RunOpt; industry: string; who: { name: string; business: string; email: string; phone: string }; hold?: { run_id: string; industry: string } | null; onPick: (area: string, run: string) => void }) {
  const [busy, setBusy] = useState(false), [state, setState] = useState<{ key: string; said: Said }>({ key: '', said: null });
  if (!area || !run) return null;
  const full = isFull(run, hold), key = `${run.id}:${industry}`, said = state.key === key ? state.said : null;
  if (!full && !isTaken(run, industry, hold)) return null;
  const trade = o.industries.find((i) => i.id === industry)?.name ?? '';
  async function join() {
    const need = !industry ? 'Pick your industry first.' : !who.name.trim() ? 'Add your name below, then join.' : !EMAIL.test(who.email.trim()) ? 'Add your email below, so we can tell you.' : '';
    if (need) { setState({ key, said: { kind: 'bad', text: need } }); return; }
    setBusy(true);
    const r = await res.join({ run_id: run!.id, industry, name: who.name, email: who.email.trim(), business_name: who.business, phone: who.phone });
    setBusy(false); if (r.ok) success();
    setState({ key, said: r.ok ? { kind: 'ok', text: r.data.message } : { kind: 'bad', text: r.error } });
  }
  return (
    <Section title={full ? `The ${longDate(run.run_date)} run in ${area.name} is full` : `${trade} is taken on this run`}>
      {!full ? <P quiet>We take one business per industry, so nobody shares a door with a rival.</P> : null}
      {otherOptions(o.areas, area, run, industry).map((x) => <Button key={x.run.id} kind="quiet" title={`${x.here ? `${x.area.name}, another date` : x.area.name}: ${longDate(x.run.run_date)}`} onPress={() => onPick(x.area.slug, x.run.id)} />)}
      {o.waitlist !== false ? (said?.kind === 'ok' ? <Note kind="ok">{said.text}</Note> : <><P>Or wait for this one. We email you if a place opens.</P><Says said={said} /><Button title="Join the waitlist" busy={busy} onPress={join} /></>) : null}
    </Section>
  );
}
