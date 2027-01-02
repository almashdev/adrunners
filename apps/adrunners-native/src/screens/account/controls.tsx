import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import { api } from '../../session';
import { accountApi, type AccountApi } from './api';
import { pageRef } from '../pages/ref';
import { InSight, Button, Card, Chip, H2, Note, Screen, Skeleton, SwitchRow, useTheme } from '../../ui';
import { space, type } from '../../theme';
import { useBack } from '../../Offline';

/** The account area's typed calls, on the app's own client (token from the Keychain). A form also says which staff page this person came through. */
const calls = accountApi(api);
export const acct: AccountApi = { ...calls, lead: async (b) => calls.lead({ ...b, page_ref: await pageRef() }) };

/** One page of a form: scrolls, lifts above the keyboard, pull to refresh when a reload is given. */
export function Page({ children, reload, narrow }: { children: ReactNode; narrow?: boolean; reload?: () => unknown; busy?: boolean }) { return <Screen onRefresh={reload} narrow={narrow}>{children}</Screen>; }

/** Loads once, again on pull. `error` is the server's plain words; `missing` is true for a link that is not valid. */
export function useLoad<T>(fn: () => Promise<{ ok: true; data: T } | { ok: false; error: string; code: string }>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(true);
  const load = useCallback(async () => {
    setBusy(true);
    const r = await fn();
    setBusy(false);
    if (r.ok) { setData(r.data); setError(null); setCode(''); } else { setError(r.error); setCode(r.code); if (r.code === 'auth') setData(null); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { Promise.resolve().then(load); }, [load]);
  useBack(load);
  return { data, error, missing: code === 'not_found', auth: code === 'auth', busy, load, setData };
}

export const Loading = () => <><Skeleton lines={2} height={26} /><Skeleton cards={3} /></>;
export type Said = { kind: 'ok' | 'bad'; text: string } | null;
export const Says = ({ said }: { said: Said }) => (said ? <InSight key={said.text}><Note kind={said.kind}>{said.text}</Note></InSight> : null);

/** One picked out of several: areas, dates, sizes, slot types. */
export { Choice as Chips } from '../../pick';

/** Several choices at once (the calculator's areas). */
export function MultiChips({ options, values, onChange, label }: { options: Array<{ id: string; label: string }>; values: string[]; onChange: (v: string[]) => void; label: string }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: space.s }} accessibilityLabel={label}>
      <Text style={{ color: c.text, fontSize: type.small + 1, fontWeight: '600' }}>{label}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{options.map((o) => { const on = values.includes(o.id); return <Chip key={o.id} role="checkbox" label={o.label} on={on} onPress={() => onChange(on ? values.filter((x) => x !== o.id) : [...values, o.id])} />; })}</View>
    </View>
  );
}
/** A tick box as a switch row. */
export const Check = ({ label, value, onChange }: { label: ReactNode; value: boolean; onChange: (v: boolean) => void }) => <SwitchRow label={label} value={value} onChange={onChange} />;
export { KV } from '../../ui';

/** A section card with a heading, as the website's account sections. */
export function Section({ title, children }: { title?: string; children: ReactNode }) {
  return <Card>{title ? <H2>{title}</H2> : null}{children}</Card>;
}

/** The "Still needed" line beside a send button (the website lists what is missing and keeps what was typed). */
export const Missing = ({ items, tried }: { items: string[]; tried: boolean }) => (tried && items.length ? <Note kind="warn">Still needed: {items.join(', ')}.</Note> : null);
export { Button };
