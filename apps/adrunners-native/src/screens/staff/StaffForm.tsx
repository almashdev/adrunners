import { useState } from 'react';
import { Switch, Text, View } from 'react-native';
import { Button, Field, H2, Note, Pressy, success, useTheme } from '../../ui';
import { radius, space, type } from '../../theme';
import type { Value } from './api';
import { formValues, whatIsMissing, type FieldSpec } from './form';
import { staffApi } from './session';

/** A staff form that sends one site write (the site's action name). It keeps what was typed, lists what is missing beside
 *  the send button, and shows the database's refusal in its own words. */
export function StaffForm({ title, fields, action, extra = {}, initial = {}, send = 'Save', onDone }: { title?: string; fields: FieldSpec[]; action: string; extra?: Record<string, Value>; initial?: Record<string, string>; send?: string; onDone?: (message: string) => void }) {
  const { c } = useTheme();
  const [v, setV] = useState<Record<string, string>>(initial);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ ok: boolean; m: string } | null>(null);
  const [tried, setTried] = useState(false);
  const missing = whatIsMissing(fields, v);
  const set = (k: string, x: string) => setV((o) => ({ ...o, [k]: x }));
  async function go() {
    setTried(true); setSaid(null);
    if (missing) return;
    setBusy(true);
    const r = await staffApi.act(action, { ...formValues(fields, v), ...extra });
    setBusy(false);
    if (r.ok) { success(); setSaid({ ok: true, m: r.data.message }); onDone?.(r.data.message); } else setSaid({ ok: false, m: r.error });
  }
  return (
    <View style={{ gap: space.m }}>
      {title ? <H2>{title}</H2> : null}
      {fields.map((f) => {
        const val = v[f.name] ?? '';
        if (f.kind === 'switch') return (
          <View key={f.name} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 }}>
            <Text style={{ color: c.text, fontSize: type.body, flex: 1 }}>{f.label}</Text>
            <Switch accessibilityLabel={f.label} value={val === 'true'} onValueChange={(on) => set(f.name, on ? 'true' : 'false')} />
          </View>);
        if (f.kind === 'select') return (
          <View key={f.name} style={{ gap: space.xs }}>
            <Text style={{ color: c.text2, fontSize: type.small }}>{f.label}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
              {(f.options ?? []).map((o) => (
                <Pressy key={o.value} label={o.label} onPress={() => set(f.name, o.value)}>
                  <View style={{ paddingHorizontal: space.m, minHeight: 44, justifyContent: 'center', borderRadius: radius.inner, borderWidth: 1, borderColor: val === o.value ? c.ink : c.line, backgroundColor: val === o.value ? c.ink : c.card }}>
                    <Text style={{ color: val === o.value ? c.onInk : c.text, fontSize: type.body }}>{o.label}</Text>
                  </View>
                </Pressy>))}
            </View>
          </View>);
        return <Field key={f.name} label={f.label} value={val} onChangeText={(x) => set(f.name, x)} placeholder={f.hint}
          multiline={f.kind === 'textarea'} numberOfLines={f.kind === 'textarea' ? 4 : 1} maxLength={f.max ?? 4000}
          keyboardType={f.kind === 'money' ? 'decimal-pad' : f.kind === 'number' ? 'numeric' : f.kind === 'email' ? 'email-address' : f.kind === 'phone' ? 'phone-pad' : 'default'}
          autoCapitalize={f.kind === 'email' ? 'none' : 'sentences'} />;
      })}
      {tried && missing ? <Note kind="warn">{missing}</Note> : null}
      {said ? <Note kind={said.ok ? 'ok' : 'bad'}>{said.m}</Note> : null}
      <Button title={send} busy={busy} onPress={go} />
    </View>
  );
}
