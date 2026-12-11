import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, RefreshControl, ScrollView, Switch, Text, View } from 'react-native';
import { api } from '../../session';
import { accountApi, type AccountApi } from './api';
import { Button, Card, Note, Pressy, Skeleton, useTheme } from '../../ui';
import { HIT, radius, space, type } from '../../theme';

/** The account area's typed calls, on the app's own client (token from the Keychain). */
export const acct: AccountApi = accountApi(api);

/** One page of a form: scrolls, lifts above the keyboard, pull to refresh when a reload is given. */
export function Page({ children, reload, busy }: { children: ReactNode; reload?: () => void; busy?: boolean }) {
  const { c } = useTheme();
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space.l, gap: space.l, paddingBottom: space.xxl }}
        refreshControl={reload ? <RefreshControl refreshing={!!busy} onRefresh={reload} /> : undefined}>{children}</ScrollView>
    </KeyboardAvoidingView>
  );
}

/** Loads once, again on pull. `error` is the server's plain words; `missing` is true for a link that is not valid. */
export function useLoad<T>(fn: () => Promise<{ ok: true; data: T } | { ok: false; error: string; code: string }>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(true);
  const load = useCallback(async () => {
    setBusy(true);
    const r = await fn();
    setBusy(false);
    if (r.ok) { setData(r.data); setError(null); setMissing(false); } else { setError(r.error); setMissing(r.code === 'not_found'); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { Promise.resolve().then(load); }, [load]);
  return { data, error, missing, busy, load, setData };
}

export const Loading = () => <Skeleton lines={5} />;
export type Said = { kind: 'ok' | 'bad'; text: string } | null;
export const Says = ({ said }: { said: Said }) => (said ? <Note kind={said.kind}>{said.text}</Note> : null);

/** A row of choices (one picked), 44 pt targets, for areas, dates, sizes, slot types. */
export function Chips<T extends string>({ options, value, onChange, label, disabled }: { options: Array<{ id: T; label: string; off?: boolean }>; value: T | ''; onChange: (v: T) => void; label: string; disabled?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: space.xs }} accessibilityRole="radiogroup" accessibilityLabel={label}>
      <Text style={{ color: c.text2, fontSize: type.small, fontWeight: '600' }}>{label}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        {options.map((o) => {
          const on = value === o.id;
          return (
            <Pressy key={o.id} role="button" label={`${o.label}${on ? ', selected' : ''}`} disabled={disabled || o.off} onPress={() => onChange(o.id)}>
              <View style={{ minHeight: HIT, paddingHorizontal: space.l, justifyContent: 'center', borderRadius: radius.inner, borderWidth: 1.5, borderColor: on ? c.ink : c.line, backgroundColor: on ? c.surface : c.card, opacity: disabled || o.off ? 0.45 : 1 }}>
                <Text style={{ color: on ? c.ink : c.text, fontSize: type.body, fontWeight: '600' }}>{o.label}</Text>
              </View>
            </Pressy>);
        })}
      </View>
    </View>
  );
}

/** Several choices at once (the calculator's areas). */
export function MultiChips({ options, values, onChange, label }: { options: Array<{ id: string; label: string }>; values: string[]; onChange: (v: string[]) => void; label: string }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: space.xs }} accessibilityLabel={label}>
      <Text style={{ color: c.text2, fontSize: type.small, fontWeight: '600' }}>{label}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        {options.map((o) => {
          const on = values.includes(o.id);
          return (
            <Pressy key={o.id} label={`${o.label}${on ? ', selected' : ''}`} onPress={() => onChange(on ? values.filter((x) => x !== o.id) : [...values, o.id])}>
              <View style={{ minHeight: HIT, paddingHorizontal: space.l, justifyContent: 'center', borderRadius: radius.inner, borderWidth: 1.5, borderColor: on ? c.ink : c.line, backgroundColor: on ? c.surface : c.card }}>
                <Text style={{ color: on ? c.ink : c.text, fontSize: type.body, fontWeight: '600' }}>{o.label}</Text>
              </View>
            </Pressy>);
        })}
      </View>
    </View>
  );
}

/** A tick box as a switch row. */
export function Check({ label, value, onChange }: { label: ReactNode; value: boolean; onChange: (v: boolean) => void }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: HIT }}>
      <View style={{ flex: 1 }}>{typeof label === 'string' ? <Text style={{ color: c.text, fontSize: type.body, lineHeight: 22 }}>{label}</Text> : label}</View>
      <Switch value={value} onValueChange={onChange} accessibilityLabel={typeof label === 'string' ? label : undefined} />
    </View>
  );
}

/** A label and a value on one line (the website's definition lists). */
export function KV({ k, v, strong }: { k: string; v: string | null | undefined; strong?: boolean }) {
  const { c } = useTheme();
  if (v === null || v === undefined || v === '') return null;
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.l, paddingVertical: space.s, borderTopWidth: 1, borderColor: c.line }}>
      <Text style={{ color: c.text2, fontSize: type.body - 1, fontWeight: '600' }}>{k}</Text>
      <Text style={{ flex: 1, textAlign: 'right', color: c.text, fontSize: type.body - 1, fontWeight: strong ? '800' : '500' }}>{v}</Text>
    </View>
  );
}

/** A section card with a heading, as the website's account sections. */
export function Section({ title, children }: { title?: string; children: ReactNode }) {
  const { c } = useTheme();
  return <Card>{title ? <Text accessibilityRole="header" style={{ color: c.text, fontSize: type.h2, fontWeight: '700' }}>{title}</Text> : null}{children}</Card>;
}

/** The "Still needed" line beside a send button (the website lists what is missing and keeps what was typed). */
export const Missing = ({ items, tried }: { items: string[]; tried: boolean }) => (tried && items.length ? <Note kind="warn">Still needed: {items.join(', ')}.</Note> : null);
export { Button };
