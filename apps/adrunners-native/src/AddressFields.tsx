import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { placeAsk, postalArea, tidyPostal } from './address';
import { acct } from './screens/account/controls';
import { space } from './theme';
import { Chip, Field } from './ui';

type Props = { label: string; value: string; onChange: (v: string) => void };
/** A postal code that says its town and province under it, so a typing slip shows. */
export function PostalField({ label, value, onChange }: Props) {
  const [place, setPlace] = useState({ area: '', words: '' }), area = postalArea(value);
  useEffect(() => {
    if (!area) return;
    let on = true;
    void acct.postalPlace(area).then((r) => { if (on) setPlace({ area, words: (r.ok && r.data.place) || '' }); });
    return () => { on = false; };
  }, [area]);
  return <Field label={label} value={value} onChangeText={onChange} onBlur={() => onChange(tidyPostal(value))} hint={area && area === place.area ? place.words : undefined} autoComplete="postal-code" autoCapitalize="characters" maxLength={7} />;
}
/** A town (or, with `hood`, a neighbourhood or postal area) with names to tap while typing. Any other words are fine too. */
export function PlaceField({ label, value, onChange, hood = false, max = 80 }: Props & { hood?: boolean; max?: number }) {
  const [rows, setRows] = useState<Array<{ name: string; label: string }>>([]), picked = useRef(value.trim()), typed = useRef(false);
  useEffect(() => {
    const q = typed.current ? placeAsk(value, picked.current) : '';
    if (!q) { setRows([]); return; }
    let on = true;
    const t = setTimeout(() => { void acct.places(hood ? 'hood' : 'city', q).then((r) => { if (on) setRows(r.ok ? r.data.rows.filter((x) => x.name !== q).slice(0, 4) : []); }); }, 250);
    return () => { on = false; clearTimeout(t); };
  }, [value, hood]);
  return (
    <View style={{ gap: space.s }}>
      <Field label={label} value={value} onChangeText={(v) => { typed.current = true; picked.current = ''; onChange(v); }} autoComplete={hood ? 'off' : 'postal-address-locality'} autoCapitalize="words" maxLength={max} />
      {rows.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{rows.map((r) => <Chip key={r.label} label={r.label} onPress={() => { picked.current = r.name; setRows([]); onChange(r.name); }} />)}</View> : null}
    </View>
  );
}
