import { useEffect, useState } from 'react';
import { ScrollView, Switch, Text, View } from 'react-native';
import type { Answer, ChoiceView } from '../api';
import { api } from '../session';
import { Button, Card, H1, Note, P, Screen, Skeleton, success, useTheme } from '../ui';
import { space } from '../theme';

const CH: Record<string, string> = { email: 'Email', push: 'Phone alert', text: 'Text' };
const PACE: Array<['instant' | 'daily' | 'weekly', string]> = [['instant', 'At once'], ['daily', 'One email a day'], ['weekly', 'One email a week']];
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

// Email, phone alert and text choices by topic, how often, and quiet hours: the same choices as the site (the database is
// the same). Security, agreements, money and booking confirmations stay on and are shown that way.
export interface ChoiceSource { load: () => Promise<Answer<ChoiceView>>; save: (b: Record<string, boolean | string>) => Promise<Answer<unknown>> }
/** `source` is the signed-in member's by default; the link at the foot of an email gives its own (no sign-in needed). */
export function Choices({ back, source }: { back?: () => void; source?: ChoiceSource }) {
  const src: ChoiceSource = source ?? { load: () => api.choices(), save: (b) => api.saveChoices(b) };
  const { c } = useTheme();
  const [view, setView] = useState<ChoiceView | null>(null);
  const [on, setOn] = useState<Record<string, boolean>>({});
  const [pace, setPace] = useState<'instant' | 'daily' | 'weekly'>('instant');
  const [quiet, setQuiet] = useState(true);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'bad'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    src.load().then((r) => {
      if (!r.ok) return setMsg({ kind: 'bad', text: r.error });
      setView(r.data); setPace(r.data.profile.cadence); setQuiet(r.data.profile.quiet_on);
      const m: Record<string, boolean> = {};
      for (const t of r.data.topics) for (const ch of t.channels) m[`t_${t.topic}_${ch}`] = t.locked || t.on[ch] !== false;
      setOn(m);
    });
  }, []);
  async function save() {
    if (!view) return;
    setBusy(true);
    const body: Record<string, boolean | string> = { cadence: pace, quiet_on: quiet, quiet_from: hhmm(view.profile.quiet_from), quiet_until: hhmm(view.profile.quiet_until) };
    for (const t of view.topics) if (!t.locked) for (const ch of t.channels) body[`t_${t.topic}_${ch}`] = !!on[`t_${t.topic}_${ch}`];
    const r = await src.save(body);
    setBusy(false);
    setMsg(r.ok ? { kind: 'ok', text: 'Saved.' } : { kind: 'bad', text: r.error });
    if (r.ok) success();
  }
  return (
    <ScrollView>
      <Screen scroll={false}>
        <H1>What we send you</H1>
        {view === null ? <Skeleton rows={5} /> : (
          <>
            {view.topics.map((t) => (
              <Card key={t.topic}>
                <Text style={{ fontSize: 16, fontWeight: '600', color: c.text }}>{t.label}</Text>
                <P quiet>{t.hint}{t.locked ? ' Always on: we must be able to reach you about this.' : ''}</P>
                {t.channels.map((ch) => (
                  <View key={ch} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.m, minHeight: 44 }}>
                    <Text style={{ fontSize: 16, color: c.text }}>{CH[ch]}</Text>
                    <Switch value={!!on[`t_${t.topic}_${ch}`]} disabled={t.locked} onValueChange={(v) => setOn((o) => ({ ...o, [`t_${t.topic}_${ch}`]: v }))} accessibilityLabel={`${t.label} by ${CH[ch]!.toLowerCase()}`} />
                  </View>))}
              </Card>))}
            <Card>
              <P>How often</P>
              {PACE.map(([v, l]) => <Button key={v} kind={pace === v ? 'primary' : 'quiet'} title={l} onPress={() => setPace(v)} />)}
              <P quiet>A digest holds the emails you may switch off. Receipts, security notices and anything urgent still come at once.</P>
            </Card>
            <Card>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.m }}>
                <Text style={{ flex: 1, fontSize: 16, color: c.text }}>No texts or phone alerts from {hhmm(view.profile.quiet_from)} to {hhmm(view.profile.quiet_until)}</Text>
                <Switch value={quiet} onValueChange={setQuiet} accessibilityLabel="Quiet hours" />
              </View>
            </Card>
            {msg ? <Note kind={msg.kind}>{msg.text}</Note> : null}
            <Button title="Save my choices" busy={busy} onPress={save} />
          </>)}
        {back ? <Button kind="quiet" title="Back" onPress={back} /> : null}
      </Screen>
    </ScrollView>
  );
}
