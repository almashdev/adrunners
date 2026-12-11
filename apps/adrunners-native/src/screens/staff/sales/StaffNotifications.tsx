import { useEffect, useState } from 'react';
import { Switch, Text, View } from 'react-native';
import { Button, Card, Field, H2, Note, P, success, useTheme } from '../../../ui';
import { space } from '../../../theme';
import { StaffGate } from '../StaffGate';
import { staffApi } from '../session';
import { hhmm, notifyBody, notifyStart, timeOk, type NotifyView } from './sales';
import { Page, useRead } from './shared';

const CH: Record<string, string> = { email: 'Email', push: 'Phone alert', text: 'Text' };
const PACE: Array<['instant' | 'daily' | 'weekly', string]> = [['instant', 'At once'], ['daily', 'One email a day'], ['weekly', 'One email a week (Monday)']];

/** Your own email, phone alert and text choices by topic, how often, and quiet hours. Access, site health and money emails stay on. */
export function StaffNotifications() {
  return <StaffGate path="/staff/notifications">{() => <Body />}</StaffGate>;
}
function Body() {
  const { c } = useTheme();
  const { data: view, err, busy, reload } = useRead<NotifyView>('notify');
  const [on, setOn] = useState<Record<string, boolean>>({});
  const [pace, setPace] = useState<string>('instant');
  const [quiet, setQuiet] = useState(false);
  const [from, setFrom] = useState(''); const [until, setUntil] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; m: string } | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!view) return;
    setOn(notifyStart(view)); setPace(view.profile.cadence); setQuiet(view.profile.quiet_on); setFrom(hhmm(view.profile.quiet_from)); setUntil(hhmm(view.profile.quiet_until));
  }, [view]);
  async function save() {
    if (!view) return;
    if (!timeOk(from) || !timeOk(until)) { setMsg({ ok: false, m: 'Write the quiet hours as 22:00 style times.' }); return; }
    setSaving(true); setMsg(null);
    const r = await staffApi.act('notify_save', notifyBody(view, on, pace, quiet, from, until));
    setSaving(false);
    if (r.ok) { success(); setMsg({ ok: true, m: r.data.message }); } else setMsg({ ok: false, m: r.error });
  }
  return (
    <Page title="Email choices" sub="Your own choices. Access, site health and money emails stay on. The daily digests and the content plan are yours to switch off." busy={busy} onRefresh={reload} err={err} loaded={!!view}>
      {view ? (
        <>
          {view.topics.map((t) => (
            <Card key={t.topic}>
              <H2>{t.label}</H2>
              <P quiet>{t.hint}{t.locked ? ' Always on: we must be able to reach you about this.' : ''}</P>
              {t.channels.map((ch) => (
                <View key={ch} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.m, minHeight: 44 }}>
                  <Text style={{ color: c.text, fontSize: 16 }}>{CH[ch] ?? ch}</Text>
                  <Switch value={!!on[`${t.topic}_${ch}`]} disabled={t.locked} onValueChange={(v) => setOn((o) => ({ ...o, [`${t.topic}_${ch}`]: v }))} accessibilityLabel={`${t.label} by ${(CH[ch] ?? ch).toLowerCase()}`} />
                </View>))}
            </Card>))}
          <Card>
            <H2>How often</H2>
            {PACE.map(([v, l]) => <Button key={v} kind={pace === v ? 'primary' : 'quiet'} title={l} onPress={() => setPace(v)} />)}
            <P quiet>A digest holds the emails you may switch off. Receipts, security notices and anything urgent still come at once.</P>
          </Card>
          <Card>
            <H2>Quiet hours (Toronto time)</H2>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 }}>
              <Text style={{ color: c.text, fontSize: 16, flex: 1 }}>No texts or phone alerts</Text>
              <Switch value={quiet} onValueChange={setQuiet} accessibilityLabel="Quiet hours" />
            </View>
            <Field label="From (like 22:00)" value={from} onChangeText={setFrom} keyboardType="numbers-and-punctuation" maxLength={5} />
            <Field label="Until (like 07:00)" value={until} onChangeText={setUntil} keyboardType="numbers-and-punctuation" maxLength={5} />
          </Card>
          {msg ? <Note kind={msg.ok ? 'ok' : 'bad'}>{msg.m}</Note> : null}
          <Button title="Save my choices" busy={saving} onPress={save} />
        </>) : null}
    </Page>
  );
}
