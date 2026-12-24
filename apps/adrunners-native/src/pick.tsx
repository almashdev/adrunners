import { useState } from 'react';
import { Text, View } from 'react-native';
import { addMonth, iso, MONTHS, readDate, shortDate, today, weeks } from './dates';
import { Button, Chip, Icon, IconButton, Pressy, Row, SearchField, Sheet, useTheme, type IconName } from './ui';
import { font, radius, space, type } from './theme';

export interface Option<T extends string = string> { id: T; label: string; off?: boolean; detail?: string }

/** The closed face of a picker: looks like a field, opens a sheet. */
function Face({ label, shown, placeholder, icon, onPress, disabled }: { label: string; shown: string; placeholder: string; icon: IconName; onPress: () => void; disabled?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: c.text, fontSize: type.small + 1, fontWeight: '600' }}>{label}</Text>
      <Pressy label={`${label}: ${shown || placeholder}`} hint="Opens a list" disabled={disabled} onPress={onPress}>
        <View style={{ minHeight: 51, flexDirection: 'row', alignItems: 'center', gap: space.s, paddingHorizontal: space.m, borderRadius: radius.inner, borderWidth: 1.5, borderColor: c.line, backgroundColor: c.card, opacity: disabled ? 0.45 : 1 }}>
          <Text numberOfLines={2} style={{ flex: 1, color: shown ? c.text : c.text2, fontSize: type.input }}>{shown || placeholder}</Text><Icon name={icon} size={18} color={c.text2} />
        </View>
      </Pressy>
    </View>
  );
}

/** Pick one. A few choices show as pills; more than `few` open a sheet that can be searched. */
export function Choice<T extends string>({ options, value, onChange, label, disabled, few = 6 }: { options: Array<Option<T>>; value: T | ''; onChange: (v: T) => void; label: string; disabled?: boolean; few?: number }) {
  const { c } = useTheme();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  if (options.length <= few) return (
    <View style={{ gap: space.s }} accessibilityRole="radiogroup" accessibilityLabel={label}>
      <Text style={{ color: c.text, fontSize: type.small + 1, fontWeight: '600' }}>{label}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{options.map((o) => <Chip key={o.id} role="radio" label={o.label} on={value === o.id} disabled={disabled || o.off} onPress={() => onChange(o.id)} />)}</View>
    </View>
  );
  const n = q.trim().toLowerCase();
  const list = options.filter((o) => !n || o.label.toLowerCase().includes(n));
  const close = () => { setOpen(false); setQ(''); };
  return (
    <>
      <Face label={label} shown={options.find((o) => o.id === value)?.label ?? ''} placeholder="Choose" icon="chevron-down" disabled={disabled} onPress={() => setOpen(true)} />
      <Sheet open={open} onClose={close} title={label}>
        {options.length > 10 ? <SearchField value={q} onChange={setQ} /> : null}
        <View>{list.map((o, i) => <Row key={o.id} title={o.label} detail={o.off ? 'Not open' : o.detail} last={i === list.length - 1} badge={o.id === value ? <Icon name="check" size={20} color={c.ink} stroke={2.6} /> : undefined} onPress={o.off ? undefined : () => { onChange(o.id); close(); }} />)}</View>
        {list.length ? null : <Text style={{ color: c.text2, fontSize: type.body }}>Nothing matches.</Text>}
      </Sheet>
    </>
  );
}

/** A date from a month calendar. The value is a plain date such as 2026-12-24, or ''. */
export function DateField({ label, value, onChange, clear = true }: { label: string; value: string; onChange: (v: string) => void; clear?: boolean }) {
  const { c } = useTheme();
  const [open, setOpen] = useState(false);
  const now = readDate(today())!;
  const picked = readDate(value);
  const [at, setAt] = useState({ y: now.y, m: now.m });
  const show = () => { setAt(picked ? { y: picked.y, m: picked.m } : { y: now.y, m: now.m }); setOpen(true); };
  const choose = (v: string) => { onChange(v); setOpen(false); };
  return (
    <>
      <Face label={label} shown={shortDate(value)} placeholder="Pick a date" icon="calendar-days" onPress={show} />
      <Sheet open={open} onClose={() => setOpen(false)} title={label}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <IconButton icon="chevron-left" label="Month before" onPress={() => setAt(addMonth(at.y, at.m, -1))} />
          <Text accessibilityLiveRegion="polite" style={{ fontFamily: font.bold, fontSize: type.h3, color: c.text }}>{MONTHS[at.m - 1]} {at.y}</Text>
          <IconButton icon="chevron-right" label="Month after" onPress={() => setAt(addMonth(at.y, at.m, 1))} />
        </View>
        <View>
          <View style={{ flexDirection: 'row' }}>{['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <Text key={i} style={{ flex: 1, textAlign: 'center', color: c.text2, fontSize: type.small, fontWeight: '700' }}>{d}</Text>)}</View>
          {weeks(at.y, at.m).map((w, i) => (
            <View key={i} style={{ flexDirection: 'row' }}>{w.map((d, k) => {
              if (!d) return <View key={k} style={{ flex: 1 }} />;
              const v = iso(at.y, at.m, d), on = v === value, isNow = v === iso(now.y, now.m, now.d);
              return <Pressy key={k} label={`${MONTHS[at.m - 1]} ${d}`} selected={on} onPress={() => choose(v)} style={{ flex: 1 }}><View style={{ alignSelf: 'center', width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.ink : 'transparent', borderWidth: isNow && !on ? 1.5 : 0, borderColor: c.ink }}><Text style={{ color: on ? c.onInk : c.text, fontSize: type.body, fontWeight: on || isNow ? '700' : '500' }}>{d}</Text></View></Pressy>;
            })}</View>))}
        </View>
        {clear && value ? <Button kind="ghost" title="Clear the date" onPress={() => choose('')} /> : null}
      </Sheet>
    </>
  );
}
