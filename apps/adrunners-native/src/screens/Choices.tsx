import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import type { Answer, ChoiceView } from '../api';
import { api } from '../session';
import { Button, Card, Columns, Failed, H3, Header, Note, P, Screen, Skeleton, success, SwitchRow } from '../ui';
import { Choice } from '../pick';

const CH: Record<string, string> = { email: 'Email', push: 'Phone alert', text: 'Text' };
const PACE: Array<['instant' | 'daily' | 'weekly', string]> = [['instant', 'At once'], ['daily', 'One email a day'], ['weekly', 'One email a week']];
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

// Email, phone alert and text choices by topic, how often, and quiet hours: the same choices as the site (the database is
// the same). Security, agreements, money and booking confirmations stay on and are shown that way.
export interface ChoiceSource { load: () => Promise<Answer<ChoiceView>>; save: (b: Record<string, boolean | string>) => Promise<Answer<unknown>> }
/** `source` is the signed-in member's by default; the link at the foot of an email gives its own (no sign-in needed). */
export function Choices({ source }: { source?: ChoiceSource }) {
  const src = useRef<ChoiceSource>(source ?? { load: () => api.choices(), save: (b) => api.saveChoices(b) });
  const [view, setView] = useState<ChoiceView | null>(null);
  const [on, setOn] = useState<Record<string, boolean>>({});
  const [pace, setPace] = useState<'instant' | 'daily' | 'weekly'>('instant');
  const [quiet, setQuiet] = useState(true);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'bad'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const r = await src.current.load();
    if (!r.ok) return setMsg({ kind: 'bad', text: r.error });
    setMsg(null); setView(r.data); setPace(r.data.profile.cadence); setQuiet(r.data.profile.quiet_on);
    const m: Record<string, boolean> = {};
    for (const t of r.data.topics) for (const ch of t.channels) m[`t_${t.topic}_${ch}`] = t.locked || t.on[ch] !== false;
    setOn(m);
  }, []);
  useEffect(() => { Promise.resolve().then(load); }, [load]);
  async function save() {
    if (!view) return;
    setBusy(true);
    const body: Record<string, boolean | string> = { cadence: pace, quiet_on: quiet, quiet_from: hhmm(view.profile.quiet_from), quiet_until: hhmm(view.profile.quiet_until) };
    for (const t of view.topics) if (!t.locked) for (const ch of t.channels) body[`t_${t.topic}_${ch}`] = !!on[`t_${t.topic}_${ch}`];
    const r = await src.current.save(body);
    setBusy(false);
    setMsg(r.ok ? { kind: 'ok', text: 'Saved.' } : { kind: 'bad', text: r.error });
    if (r.ok) success();
  }
  return (
    <Screen onRefresh={load}>
      <Header title="What we send you" lead="Pick how each kind of message reaches you." />
      {view === null ? (msg ? <Failed text={msg.text} onRetry={load} /> : <Skeleton cards={4} />) : (
        <>
          <Columns>
            {view.topics.map((t) => (
              <Card key={t.topic}>
                <H3>{t.label}</H3>
                <P quiet>{t.hint}{t.locked ? ' Always on: we must be able to reach you about this.' : ''}</P>
                <View>{t.channels.map((ch) => <SwitchRow key={ch} label={CH[ch] ?? ch} disabled={t.locked} value={!!on[`t_${t.topic}_${ch}`]} onChange={(v) => setOn((o) => ({ ...o, [`t_${t.topic}_${ch}`]: v }))} />)}</View>
              </Card>))}
            <Card>
              <Choice label="How often" value={pace} onChange={setPace} options={PACE.map(([id, label]) => ({ id, label }))} />
              <P quiet>A digest holds the emails you may switch off. Receipts, security notices and anything urgent still come at once.</P>
            </Card>
            <Card><SwitchRow label="Quiet hours" detail={`No texts or phone alerts from ${hhmm(view.profile.quiet_from)} to ${hhmm(view.profile.quiet_until)}`} value={quiet} onChange={setQuiet} /></Card>
          </Columns>
          {msg ? <Note kind={msg.kind}>{msg.text}</Note> : null}
          <Button title="Save my choices" busy={busy} onPress={save} />
        </>)}
    </Screen>
  );
}
