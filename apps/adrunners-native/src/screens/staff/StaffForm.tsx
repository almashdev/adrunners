import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { Button, Field, H2, Note, success, SwitchRow } from '../../ui';
import { PlaceField } from '../../AddressFields';
import { Choice, DateField } from '../../pick';
import { space } from '../../theme';
import type { Value } from './api';
import { afterSave, formValues, whatIsMissing, type FieldSpec } from './form';
import { useSavedFields } from '@almash/kit/native-app/useSavedFields';
import { staffApi } from './session';
import { refusedSay, SaidNote, type Said } from './SaidNote';

/** A staff form that sends one site write (the site's action name). It keeps what was typed until it is saved, lists what is missing beside
 *  the send button, and shows the database's refusal in its own words. */
export function StaffForm({ title, fields, action, extra = {}, initial = {}, send = 'Save', onDone, before }: { title?: string; fields: FieldSpec[]; action: string; extra?: Record<string, Value>; initial?: Record<string, string>; send?: string; onDone?: (message: string) => void; before?: (v: Record<string, string>) => ReactNode }) {
  const [v, setV] = useState<Record<string, string>>(initial);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<Said | null>(null);
  const [tried, setTried] = useState(false);
  // only the boxes with a saved value follow it: words typed in the others stay
  useSavedFields(initial, (next) => setV((o) => ({ ...o, ...next(o) })));
  const missing = whatIsMissing(fields, v);
  const set = (k: string, x: string) => setV((o) => ({ ...o, [k]: x }));
  async function go() {
    setTried(true); setSaid(null);
    if (missing) return;
    setBusy(true);
    const r = await staffApi.act(action, { ...formValues(fields, v), ...extra });
    setBusy(false);
    if (r.ok) { success(); setTried(false); setV((o) => afterSave(fields, initial, o)); setSaid({ ok: true, m: r.data.message }); onDone?.(r.data.message); } else setSaid(refusedSay(r));
  }
  return (
    <View style={{ gap: space.m }}>
      {title ? <H2>{title}</H2> : null}
      {fields.map((f) => {
        const val = v[f.name] ?? '';
        if (f.kind === 'switch') return <SwitchRow key={f.name} label={f.label} value={val === 'true'} onChange={(on) => set(f.name, on ? 'true' : 'false')} />;
        if (f.kind === 'select') return <Choice key={f.name} label={f.label} value={val} onChange={(x) => set(f.name, x)} options={(f.options ?? []).map((o) => ({ id: o.value, label: o.label }))} />;
        if (f.kind === 'date') return <DateField key={f.name} label={f.label} value={val} onChange={(x) => set(f.name, x)} />;
        if (f.kind === 'city' || f.kind === 'hood') return <PlaceField key={f.name} label={f.label} value={val} onChange={(x) => set(f.name, x)} hood={f.kind === 'hood'} max={f.max} />;
        return <Field key={f.name} label={f.label} value={val} onChangeText={(x) => set(f.name, x)} placeholder={f.hint}
          style={f.kind === 'textarea' && (initial[f.name]?.length ?? 0) > 200 ? { minHeight: 260 } : undefined} multiline={f.kind === 'textarea'} maxLength={f.max ?? 4000}
          keyboardType={f.kind === 'money' ? 'decimal-pad' : f.kind === 'number' ? (f.minus ? 'numbers-and-punctuation' : 'decimal-pad') : f.kind === 'email' ? 'email-address' : f.kind === 'phone' ? 'phone-pad' : undefined}
          autoCapitalize={f.kind === 'email' ? 'none' : 'sentences'} />;
      })}
      {tried && missing ? <Note kind="warn">{missing}</Note> : null}
      {said ? <SaidNote said={said} /> : null}
      {before?.(v)}
      <Button title={send} busy={busy} onPress={go} />
    </View>
  );
}
