// The app's design system: every screen takes its parts from here and nowhere else (no one-off buttons or inputs). It keeps the names
// of the kit's component set (@almash/kit/native-app/ui), drawn in AdRunners' look: the site's heading face, cream ground, white
// cards with a hairline, logo blue, lucide icons. Theme, press timing and reduced motion are the kit's. How to use it: README.md.
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode, type Ref } from 'react';
import { ActivityIndicator, Animated, Easing, FlatList, Image, Keyboard, KeyboardAvoidingView, LayoutAnimation, Modal, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Switch, Text, TextInput, useWindowDimensions, View, type HostInstance, type KeyboardEvent, type ScrollViewInstance, type ViewInstance, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { useTheme } from '@almash/kit/native-app/theme';
import { Icon, type IconName } from './icons';
import { Columns, Grid, InPair, Tiles, useFoldHalf, useKeepPlace, useWide, useWindowEdges, flat, whole } from './layout';
import { chunk } from './view/rows';
import { sightAt } from './layout-logic';
import { brandInk, font, HIT, lift, motion, radius, space, tint, type } from './theme';

import { Done } from '@almash/kit/native-app/Done';
import { useAmount } from '@almash/kit/native-app/ui';
import { typingFor } from '@almash/kit/native-app/typing';
import { voice } from '@almash/kit/native-app/voice-slot';
export { useTheme, ThemeProvider } from '@almash/kit/native-app/theme';
import { usePageTitle } from './page-top';
export { Icon, type IconName } from './icons';
export { Columns, Grid, Pair, Panes, Tiles, useKeepPlace, usePanes, useWide } from './layout';

const ease = Easing.bezier(0.4, 0, 0.2, 1);
const tick = () => { Haptics.selectionAsync().catch(() => {}); };
export const success = () => { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); };
export type Kind = 'ok' | 'warn' | 'bad' | 'accent';

/** False while a tab is open but not in front: loops and live reloads stand still. */
export const InFront = createContext(true);
export const useInFront = () => useContext(InFront);

/** Fades and lifts children in, staggered by index. Skipped under reduced motion. */
export function Reveal({ i = 0, children, style }: { i?: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { reduce } = useTheme();
  const v = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  useEffect(() => {
    if (reduce) { v.setValue(1); return; }
    Animated.timing(v, { toValue: 1, duration: motion.t3, delay: Math.min(i, 8) * motion.stagger, easing: ease, useNativeDriver: true }).start();
  }, [i, reduce, v]);
  return <Animated.View style={[{ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }, style]}>{children}</Animated.View>;
}
/** A list row that enters with the stagger. */
export const Enter = ({ index, children }: { index: number; children: ReactNode }) => <Reveal i={index}>{children}</Reveal>;

/** In a list beside its record: which of its rows is open there (src/screens/Split.tsx). */
export const PickedCtx = createContext<{ on: string | null; press: (id: string) => void } | null>(null);

/** Press squash shared by every tappable thing: a full 44 point target, a tick of haptics, dimmed while pressed. */
export function Pressy({ onPress, children, label, disabled, style, role = 'button', selected, expanded, hint, fill }: { /** what is inside takes the whole height */ fill?: boolean; onPress?: () => void | Promise<unknown>; children: ReactNode; label?: string; disabled?: boolean; style?: StyleProp<ViewStyle>; role?: 'button' | 'link' | 'tab' | 'radio' | 'checkbox'; selected?: boolean; expanded?: boolean; hint?: string }) {
  const { reduce, c } = useTheme();
  const me = useId(), picked = useContext(PickedCtx), here = picked?.on === me;
  const scale = useRef(new Animated.Value(1)).current;
  const to = (x: number) => { if (reduce) scale.setValue(1); else Animated.timing(scale, { toValue: x, duration: motion.t1, easing: ease, useNativeDriver: true }).start(); };
  return (
    <Animated.View style={[{ transform: [{ scale }] }, here ? { borderRadius: radius.outer, outlineWidth: 2, outlineStyle: 'solid', outlineColor: c.ink } : null, style]}>
      <Pressable accessibilityRole={role} accessibilityLabel={label} accessibilityHint={hint} accessibilityState={{ disabled: !!disabled, ...(selected === undefined ? {} : role === 'checkbox' || role === 'radio' ? { checked: selected } : { selected }), ...(expanded === undefined ? {} : { expanded }) }}
        disabled={disabled} hitSlop={4} onPressIn={() => to(0.97)} onPressOut={() => to(1)} onPress={() => { tick(); picked?.press(me); void onPress?.(); }} style={({ pressed }) => ({ minHeight: HIT, flexGrow: fill ? 1 : 0, justifyContent: 'center', opacity: pressed ? 0.85 : 1 })}>
        {children}
      </Pressable>
    </Animated.View>
  );
}

type ButtonKind = 'primary' | 'accent' | 'quiet' | 'danger' | 'ghost';
/** `primary` is the one main action of a screen; `quiet` has an outline; `ghost` is text alone; `danger` ends or deletes something. */
export function Button({ title, onPress, kind = 'primary', busy = false, disabled = false, icon, trail, onDark = false, small = false, label }: { title: string; /** said instead of the title, when that says too little by itself */ label?: string; onPress: () => void | Promise<unknown>; kind?: ButtonKind; busy?: boolean; disabled?: boolean; icon?: IconName; trail?: IconName; onDark?: boolean; small?: boolean }) {
  const { c } = useTheme();
  const solid = kind === 'primary' || kind === 'accent';
  const fill = useContext(InPair) ? { flexGrow: 1 } : null; // as tall as the button beside it
  const bg = solid ? (onDark ? brandInk.blueDark : c.ink) : kind === 'quiet' ? (onDark ? 'transparent' : c.card) : kind === 'danger' ? tint(c.bad, 0.1) : 'transparent';
  const fg = onDark ? brandInk.onDark : solid ? c.onInk : kind === 'danger' ? c.bad : c.ink;
  const border = onDark && !solid ? brandInk.lineDark : kind === 'quiet' ? c.line : 'transparent';
  return (
    <Pressy onPress={onPress} disabled={disabled || busy} label={label ?? title} style={fill} fill={!!fill}>
      <View style={[s.btn, fill, small ? s.btnSmall : null, { backgroundColor: bg, borderColor: border, opacity: disabled && !busy ? 0.45 : 1 }]}>
        {busy ? <ActivityIndicator color={fg} accessibilityLabel="Working" /> : <>
          {icon ? <Icon name={icon} size={small ? 16 : 18} color={fg} stroke={2.2} /> : null}
          <Text numberOfLines={3} style={[s.btnText, small ? { fontSize: type.small + 1 } : null, { color: fg }]}>{title}</Text>
          {trail ? <Icon name={trail} size={18} color={fg} stroke={2.2} /> : null}
        </>}
      </View>
    </Pressy>
  );
}
/** An icon alone. `label` is what a screen reader says. */
export function IconButton({ icon, label, onPress, color, badge }: { icon: IconName; label: string; onPress: () => void; color?: string; badge?: boolean }) {
  const { c } = useTheme();
  return <Pressy onPress={onPress} label={label}><View style={{ width: HIT, height: HIT, alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={22} color={color ?? c.text} />{badge ? <View style={{ position: 'absolute', top: 9, right: 9, width: 9, height: 9, borderRadius: 5, backgroundColor: c.ink, borderWidth: 1.5, borderColor: c.card }} /> : null}</View></Pressy>;
}

/** A labelled input. A password gets a show and hide button; `error` is drawn under it and read out. */
export function Field({ label, error, hint, style, secureTextEntry, multiline, keyboardType, speak = true, ...p }: TextInputProps & { label: string; /** "Speak instead of typing" under a long box; off for a list of lines */ speak?: boolean; error?: string; hint?: string }) {
  const Speak = voice.parts?.Speak;
  const { c } = useTheme();
  const [on, setOn] = useState(false);
  const [show, setShow] = useState(false);
  // a field that names no keyboard gets the one its label asks for; what the field says itself wins
  const typing = keyboardType || multiline || secureTextEntry ? { keyboardType } : { ...typingFor(label), ...(p.autoComplete === 'organization' ? { autoCorrect: false } : {}) }; // the phone must not "correct" the name of a business
  const amount = useAmount({ keyboardType, value: p.value, onChangeText: p.onChangeText }); // shows 12,50 as typed, the page gets 12.50
  return (
    <View style={{ gap: 6 }}>
      <Text style={[s.label, { color: c.text }]}>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: multiline ? 'flex-start' : 'center', backgroundColor: c.card, borderRadius: radius.inner, borderWidth: 1.5, borderColor: error ? c.bad : on ? c.ink : c.line }}>
        <TextInput placeholderTextColor={tint(c.text2, 0.75)} accessibilityLabel={error ? `${label}. ${error}` : label} selectionColor={c.ink} {...typing} {...p} {...amount} multiline={multiline} secureTextEntry={!!secureTextEntry && !show}
          onFocus={(e) => { setOn(true); p.onFocus?.(e); }} onBlur={(e) => { setOn(false); p.onBlur?.(e); }}
          style={[s.input, multiline ? { minHeight: 104, textAlignVertical: 'top' } : null, { color: c.text }, style]} />
        {secureTextEntry ? <IconButton icon={show ? 'eye-off' : 'eye'} label={show ? 'Hide the password' : 'Show the password'} color={c.text2} onPress={() => setShow(!show)} /> : null}
      </View>
      {Speak && multiline && speak && p.value !== undefined && p.onChangeText && p.editable !== false ? <Speak value={p.value} onText={p.onChangeText} max={p.maxLength} /> : null}
      {hint && !error ? <Text style={{ color: c.text2, fontSize: type.small, lineHeight: 18 }}>{hint}</Text> : null}
      {error ? <Text accessibilityLiveRegion="polite" style={{ color: c.bad, fontSize: type.small, lineHeight: 18 }}>{error}</Text> : null}
    </View>
  );
}
/** The search box at the top of a list. */
export function SearchField({ value, onChange, label = 'Search', onSubmit, autoFocus }: { value: string; onChange: (v: string) => void; label?: string; onSubmit?: () => void; autoFocus?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, minHeight: HIT, paddingLeft: space.m, paddingRight: value ? 0 : space.m, borderRadius: radius.inner, borderWidth: 1, borderColor: c.line, backgroundColor: c.card }}>
      <Icon name="search" size={18} color={c.text2} />
      <TextInput value={value} onChangeText={onChange} placeholder={label} placeholderTextColor={c.text2} accessibilityLabel={label} returnKeyType="search" onSubmitEditing={onSubmit} autoCapitalize="none" autoCorrect={false} autoFocus={autoFocus} maxLength={120} style={{ flex: 1, minWidth: 0, minHeight: HIT, fontSize: type.input, color: c.text, ...noOutline }} />
      {value ? <IconButton icon="x" label="Clear the search" color={c.text2} onPress={() => onChange('')} /> : null}
    </View>
  );
}
/** A setting with a switch; the whole line is as tall as a finger needs. */
export function SwitchRow({ label, detail, value, onChange, disabled, icon }: { label: ReactNode; detail?: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean; icon?: IconName }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: HIT + 4 }}>
      {icon ? <IconDot name={icon} /> : null}
      <View style={{ flex: 1, gap: 2 }}>{typeof label === 'string' ? <Text style={{ color: c.text, fontSize: type.body, lineHeight: 22 }}>{label}</Text> : label}{detail ? <Text style={{ color: c.text2, fontSize: type.small, lineHeight: 18 }}>{detail}</Text> : null}</View>
      <Switch value={value} disabled={disabled} onValueChange={(v) => { tick(); onChange(v); }} accessibilityLabel={typeof label === 'string' ? label : undefined} trackColor={{ true: c.ink, false: tint(c.text2, 0.35) }} thumbColor={brandInk.onDark} style={{ alignSelf: 'center' }} />
    </View>
  );
}
/** One choice out of two to four, side by side. */
export function Segmented<T extends string>({ options, value, onChange, label }: { options: Array<{ id: T; label: string }>; value: T; onChange: (v: T) => void; label: string }) {
  const { c } = useTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: 'row', padding: 4, gap: 4, borderRadius: radius.inner + 4, backgroundColor: tint(c.text2, 0.12) }}>
      {options.map((o) => { const on = o.id === value; return (
        <Pressy key={o.id} role="radio" selected={on} label={o.label} onPress={() => onChange(o.id)} style={{ flex: 1 }}>
          <View style={[{ minHeight: HIT, borderRadius: radius.inner, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.s, backgroundColor: on ? c.card : 'transparent' }, on ? lift : null]}><Text style={{ color: on ? c.text : c.text2, fontSize: type.small + 1, fontWeight: '700', textAlign: 'center' }}>{o.label}</Text></View>
        </Pressy>); })}
    </View>
  );
}
/** The views of one screen, or a few choices without a label over them, as pills. */
export function Picks<T extends string>({ options, value, onChange, label }: { options: Array<{ id: T; label: string }>; value: T; onChange: (v: T) => void; label: string }) {
  return <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{options.map((o) => <Chip key={o.id} role="radio" label={o.label} on={o.id === value} onPress={() => onChange(o.id)} />)}</View>;
}
/** A choice as a pill: filters, areas, sizes. */
export function Chip({ label, on, onPress, disabled, role = 'button', icon }: { label: string; on?: boolean; onPress: () => void; disabled?: boolean; role?: 'button' | 'radio' | 'checkbox' | 'link'; icon?: IconName }) {
  const { c } = useTheme();
  return (
    <View style={{ maxWidth: '100%' }}><Pressy role={role} label={label} selected={role === 'link' ? undefined : !!on} disabled={disabled} onPress={onPress}>
      <View style={{ minHeight: HIT, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: space.l, borderRadius: radius.pill, borderWidth: 1.5, borderColor: on ? c.ink : c.line, backgroundColor: on ? c.surface : c.card, opacity: disabled ? 0.45 : 1 }}>
        {on && role !== 'link' ? <Icon name="check" size={16} color={c.ink} stroke={2.6} /> : icon ? <Icon name={icon} size={16} color={c.text2} /> : null}
        <Text style={{ color: on ? c.ink : c.text, fontSize: type.small + 2, fontWeight: '600', flexShrink: 1 }}>{label}</Text>
      </View>
    </Pressy></View>
  );
}

/** Lifts what is inside above the keyboard on Android (iOS scroll views do it themselves, but not what stands under them: `all`). Knows where it starts on the screen, so a header above it does not matter. */
export function KeyboardSafe({ children, all = false, under = 0 }: { children: ReactNode; all?: boolean; /** empty space at the foot that may go behind the keyboard: the home bar's */ under?: number }) {
  const box = useRef<HostInstance>(null), keys = useRef<KeyboardEvent | null>(null);
  const [up, setUp] = useState(0);
  const on = all || Platform.OS === 'android';
  // where the page ends is asked while the keyboard comes: on an iPad it is not yet known when the page is laid out
  const fit = useCallback(() => {
    const k = keys.current;
    if (!k?.endCoordinates.height) { setUp(0); return; }
    box.current?.measureInWindow((_x, y, _w, h) => { if (keys.current === k && Number.isFinite(y + h)) setUp(Math.max(0, Math.round(y + h - k.endCoordinates.screenY - under))); });
  }, [under]);
  useEffect(() => {
    if (!on) return;
    const came = (e: KeyboardEvent) => { keys.current = e; if (Platform.OS === 'ios' && e.duration) LayoutAnimation.configureNext({ duration: e.duration, update: { duration: e.duration, type: 'keyboard' } }); fit(); };
    const left = () => { keys.current = null; setUp(0); };
    const s = Platform.OS === 'ios' ? [Keyboard.addListener('keyboardWillShow', came), Keyboard.addListener('keyboardDidShow', came), Keyboard.addListener('keyboardWillHide', left)] : [Keyboard.addListener('keyboardDidShow', came), Keyboard.addListener('keyboardDidHide', left)];
    return () => s.forEach((x) => x.remove());
  }, [on, fit]);
  return <View ref={box} style={{ flex: 1 }} onLayout={fit}><View style={{ flex: 1, paddingBottom: on ? up : 0 }}>{children}</View></View>;
}
/** The sides and foot a full screen keeps clear of the notch and the home bar. */
export function useSides() {
  const i = useSafeAreaInsets();
  return { left: i.left, right: i.right, bottom: i.bottom };
}
const InSightContext = createContext<((node: ViewInstance) => void) | null>(null);
/** The answer to a press: a page scrolled past it moves so it can be read (REQ-149). */
export function InSight({ children }: { children: ReactNode }) {
  const show = useContext(InSightContext), me = useRef<ViewInstance>(null);
  useEffect(() => { const t = setTimeout(() => { if (me.current) show?.(me.current); }, 60); return () => clearTimeout(t); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <View ref={me} collapsable={false}>{children}</View>;
}
/** A page: cream ground, readable width on a tablet, clear of the home bar and the keyboard, pull to refresh when `onRefresh` is given.
 *  `foot` stays under the scroll (a main action near the thumb). */
export function Screen({ children, scroll = true, pad = true, onRefresh, refreshing, foot, scrollRef, narrow }: { children: ReactNode; /** a short form: a readable width on a tablet */ narrow?: boolean; scroll?: boolean; pad?: boolean; onRefresh?: () => unknown; refreshing?: boolean; foot?: ReactNode; scrollRef?: Ref<ScrollViewInstance> }) {
  const { c } = useTheme();
  const { max } = useWide();
  const side = useSides();
  const [busy, setBusy] = useState(false);
  const box = useRef<ScrollViewInstance | null>(null);
  const keep = useKeepPlace((y, animated) => box.current?.scrollTo({ y, animated }));
  const content = useRef<ViewInstance>(null), at = useRef({ y: 0, h: 0 });
  const show = useCallback((node: ViewInstance) => {
    if (content.current) node.measureLayout(content.current, (_x, y, _w, h) => { const to = sightAt(y, h, at.current.y, at.current.h); if (to !== null) box.current?.scrollTo({ y: to, animated: true }); }, () => {});
  }, []);
  const inner: ViewStyle = { width: '100%', maxWidth: narrow ? 560 : max, alignSelf: 'center', padding: pad ? space.l : 0, gap: space.l };
  const sides = { flex: 1, backgroundColor: c.bg, paddingLeft: side.left, paddingRight: side.right } as const;
  if (!scroll) return <View style={sides}><View style={[inner, { flex: 1, paddingBottom: 0 }]}>{children}</View></View>;
  const pull = onRefresh ? async () => { setBusy(true); try { await onRefresh(); } finally { setBusy(false); } } : undefined;
  return (
    <KeyboardSafe all={!!foot} under={foot ? side.bottom : 0}><View style={sides}>
      <ScrollView ref={(x) => { box.current = x; if (typeof scrollRef === 'function') scrollRef(x); else if (scrollRef) scrollRef.current = x; }} {...keep} onScroll={(e) => { at.current.y = e.nativeEvent.contentOffset.y; keep.onScroll?.(e); }} onLayout={(e) => { at.current.h = e.nativeEvent.layout.height; keep.onLayout?.(e); }} style={{ flex: 1 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" automaticallyAdjustKeyboardInsets={!foot}
        contentContainerStyle={{ paddingBottom: space.xl + (foot ? 0 : side.bottom) }} refreshControl={pull ? <RefreshControl refreshing={refreshing ?? busy} onRefresh={pull} tintColor={c.ink} colors={[c.ink]} progressBackgroundColor={c.card} /> : undefined}>
        <View ref={content} collapsable={false} style={inner}><InSightContext.Provider value={show}>{children}</InSightContext.Provider></View>
      </ScrollView>
      {foot ? <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.line, backgroundColor: c.card, paddingBottom: side.bottom, marginLeft: -side.left, marginRight: -side.right, paddingLeft: side.left, paddingRight: side.right }}><View style={[inner, { padding: space.m, gap: space.s }]}>{foot}</View></View> : null}
    </View></KeyboardSafe>
  );
}

/** Cards in a long list, in one column or two: pull to refresh, the head above them, and the place kept when the phone folds. */
export function CardList<T>({ rows, keyOf, card, head, empty, onRefresh }: { rows: T[]; keyOf: (row: T) => string; card: (row: T, index: number) => ReactNode; head: ReactNode; empty: ReactNode; onRefresh: () => Promise<unknown> }) {
  const { c } = useTheme();
  const { columns: n } = useWide();
  const side = useSides();
  const [pulling, setPulling] = useState(false);
  const list = useRef<FlatList<T[]>>(null);
  const keep = useKeepPlace((y, animated) => list.current?.scrollToOffset({ offset: y, animated }));
  return (
    <Screen scroll={false} pad={false}>
      <FlatList<T[]> ref={list} {...keep} disableVirtualization={rows.length <= 60} data={chunk(rows, n)} keyExtractor={(r) => keyOf(r[0]!)} contentContainerStyle={{ gap: space.m, padding: space.l, paddingBottom: space.xl + side.bottom }}
        keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" ListHeaderComponent={<>{head}</>} ListEmptyComponent={<>{empty}</>}
        refreshControl={<RefreshControl refreshing={pulling} tintColor={c.ink} colors={[c.ink]} progressBackgroundColor={c.card} onRefresh={async () => { setPulling(true); await onRefresh(); setPulling(false); }} />}
        renderItem={({ item: line, index }) => <View style={{ flexDirection: 'row', gap: space.m }}>{Array.from({ length: n }, (_, i) => <View key={i} style={{ flex: 1, minWidth: 0 }}>{i < line.length ? <Enter index={index * n + i}>{card(line[i]!, index * n + i)}</Enter> : null}</View>)}</View>} />
    </Screen>
  );
}

/** Brings the part of a page it stands in back into sight: a long form that turns into a short "thank you" would leave the person below it. */
export const SightContext = createContext<(() => void) | null>(null);
export function BackInSight({ children }: { children: ReactNode }) {
  const show = useContext(SightContext);
  useEffect(() => { const t = setTimeout(() => show?.(), 60); return () => clearTimeout(t); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <View accessibilityLiveRegion="polite">{children}</View>;
}

/** Inside a card another card is a soft panel: no second border and shadow. */
const Inside = createContext(false);
export function Card({ children, onPress, opens, label, tone, style }: { children: ReactNode; onPress?: () => void; /** a card in a list that opens a page: a chevron says so, as on every other row */ opens?: boolean; label?: string; tone?: Kind; style?: StyleProp<ViewStyle> }) {
  const { c, dark } = useTheme();
  const inner = useContext(Inside);
  const body = <Inside.Provider value><View style={[s.card, { backgroundColor: inner ? tint(c.text2, 0.07) : c.card, borderColor: tone && tone !== 'accent' ? tint(c[tone], 0.45) : inner ? 'transparent' : c.line }, inner ? { borderRadius: radius.inner + 2, paddingHorizontal: space.m + 2 } : dark ? null : lift, style]}>{opens ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}><View style={{ flex: 1, minWidth: 0 }}>{children}</View><Icon name="chevron-right" size={18} color={c.text2} /></View> : children}</View></Inside.Provider>;
  return onPress ? <Pressy onPress={onPress} label={label} role="link">{body}</Pressy> : body;
}
const headFont = (f: string): TextStyle => ({ fontFamily: f, letterSpacing: -0.3 });
/** The page's name; a line under it says what the page is for. `side` sits at the right (a button, a badge). */
export function Header({ title, lead, side, eyebrow }: { title: string; lead?: string; side?: ReactNode; eyebrow?: string }) {
  return <View style={{ gap: 6 }}>{eyebrow ? <Eyebrow>{eyebrow}</Eyebrow> : null}<View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}><View style={{ flex: 1 }}><H1>{title}</H1></View>{side}</View>{lead ? <P quiet>{lead}</P> : null}</View>;
}
export function Eyebrow({ children, color }: { children: ReactNode; color?: string }) { const { c } = useTheme(); return <Text style={{ color: color ?? c.ink, fontSize: type.tiny + 1, fontWeight: '700', letterSpacing: 1.2, textTransform: 'uppercase' }}>{children}</Text>; }
export function H1({ children }: { children: ReactNode }) { const { c } = useTheme(); usePageTitle(typeof children === 'string' ? children : null); return <Text accessibilityRole="header" maxFontSizeMultiplier={1.6} style={[headFont(font.heavy), { fontSize: type.h1, lineHeight: 35, color: c.text }]}>{children}</Text>; }
export function H2({ children }: { children: ReactNode }) { const { c } = useTheme(); return <Text accessibilityRole="header" style={[headFont(font.bold), { fontSize: type.h2, lineHeight: 26, color: c.text }]}>{children}</Text>; }
export function H3({ children }: { children: ReactNode }) { const { c } = useTheme(); return <Text accessibilityRole="header" style={{ fontSize: type.h3, lineHeight: 23, fontWeight: '700', color: c.text }}>{children}</Text>; }
export function P({ children, quiet, center }: { children: ReactNode; quiet?: boolean; center?: boolean }) { const { c } = useTheme(); return <Text style={{ fontSize: type.body, lineHeight: 24, color: quiet ? c.text2 : c.text, textAlign: center ? 'center' : 'auto' }}>{children}</Text>; }
export function Small({ children }: { children: ReactNode }) { const { c } = useTheme(); return <Text style={{ fontSize: type.small, lineHeight: 19, color: c.text2 }}>{children}</Text>; }

const NOTE_ICON: Record<Kind, IconName> = { ok: 'circle-check', warn: 'triangle-alert', bad: 'circle-alert', accent: 'info' };
/** A short message in its own box: done, take care, or what went wrong. Read out when it appears. */
export function Note({ kind, children }: { kind: Kind; children: ReactNode }) {
  const { c } = useTheme();
  const fg = kind === 'accent' ? c.ink : c[kind];
  return (
    <View accessibilityLiveRegion="polite" accessibilityRole={kind === 'bad' ? 'alert' : undefined} style={{ flexDirection: 'row', gap: space.s + 2, padding: space.m, borderRadius: radius.inner, backgroundColor: tint(fg, 0.1) }}>
      <View style={{ paddingTop: 2 }}><Icon name={NOTE_ICON[kind]} size={18} color={fg} /></View>
      <Text style={{ flex: 1, fontSize: type.small + 2, lineHeight: 22, color: c.text }}>{children}</Text>
    </View>
  );
}
/** What came of a save: the tick when it is done, or why not. */
export function Said({ ok, children }: { ok: boolean; children: string }) { return ok ? <InSight key={children}><Done tap={false}>{children}</Done></InSight> : <InSight key={children}><Note kind="bad">{children}</Note></InSight>; }
export function Badge({ children, kind = 'accent' }: { children: ReactNode; kind?: Kind | 'quiet' }) {
  const { c } = useTheme();
  const fg = kind === 'accent' ? c.ink2 : kind === 'quiet' ? c.text2 : c[kind];
  return <View style={[s.badge, { backgroundColor: tint(fg, 0.13) }]}><Text style={{ color: fg, fontSize: type.small - 0.5, fontWeight: '700' }}>{children}</Text></View>;
}
/** An icon on a soft round ground: the front of a row or the top of a card. */
export function IconDot({ name, tone = 'accent', size = 36 }: { name: IconName; tone?: Kind; size?: number }) {
  const { c } = useTheme();
  const fg = tone === 'accent' ? c.ink : c[tone];
  return <View style={{ width: size, height: size, borderRadius: size * 0.3, alignItems: 'center', justifyContent: 'center', backgroundColor: tint(fg, 0.12) }}><Icon name={name} size={size * 0.52} color={fg} /></View>;
}

/** A row in a list: icon, title, detail, trailing text or a badge; a chevron when it opens something. The whole row is one tap target. */
export function Row({ title, detail, trailing, onPress, icon, badge, last, outside, full }: { /** a list of names that is read to its end, not cut after three lines */ full?: boolean; title: string; detail?: string; trailing?: string; onPress?: () => void; icon?: IconName; badge?: ReactNode; last?: boolean; outside?: boolean }) {
  const { c } = useTheme();
  const body = (
    <View style={[s.row, { borderColor: c.line, borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth }]}>
      {icon ? <IconDot name={icon} /> : null}
      {/* a long badge goes under the words when they would be squeezed */}
      <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.s, rowGap: 4 }}>
      <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: badge ? 150 : 0, gap: 2, minWidth: 0 }}>
        <Text numberOfLines={3} style={{ color: c.text, fontSize: type.body, lineHeight: 22, fontWeight: '600' }}>{title}</Text>
        {detail ? <Text numberOfLines={full ? undefined : 3} style={{ color: c.text2, fontSize: type.small, lineHeight: 18 }}>{detail}</Text> : null}
      </View>
      {badge ? <View>{badge}</View> : null}
      </View>
      {trailing ? <Text style={{ color: c.text2, fontSize: type.small + 1, fontWeight: '600', maxWidth: '45%', textAlign: 'right' }}>{trailing}</Text> : null}
      {onPress ? <Icon name={outside ? 'arrow-up-right' : 'chevron-right'} size={18} color={c.text2} /> : null}
    </View>
  );
  return onPress ? <Pressy onPress={onPress} role="link" label={[title, detail, trailing].filter(Boolean).join(', ')}>{body}</Pressy> : body;
}
/** Rows on one card, with a heading above it: the shape of a settings list or a menu. */
export function Group({ title, children }: { title?: string; children: ReactNode }) {
  return <View style={{ gap: space.s }}>{title ? <View style={{ paddingHorizontal: 2 }}><H2>{title}</H2></View> : null}<Card style={{ gap: 0, paddingVertical: space.xs }}>{children}</Card></View>;
}
/** A label and its value on one line; nothing when the value is empty. A long value wraps under its own start. */
export function KV({ k, v, strong, last }: { k: string; v: string | number | null | undefined; strong?: boolean; last?: boolean }) {
  const { c } = useTheme();
  if (v === null || v === undefined || v === '') return null;
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.l, paddingVertical: space.s + 1, borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth, borderColor: c.line }}>
      <Text style={{ color: c.text2, fontSize: type.small + 1, lineHeight: 21, flexShrink: 0, maxWidth: '50%' }}>{k}</Text>
      <Text selectable style={{ flex: 1, minWidth: 0, textAlign: 'right', color: c.text, fontSize: strong ? type.body + 1 : type.small + 2, lineHeight: 21, fontWeight: strong ? '700' : '600' }}>{String(v)}</Text>
    </View>
  );
}
/** One number with its name: a tile on a home screen or a dashboard. */
export function Stat({ label, value, unit, icon, tone, onPress }: { label: string; value: string | number; unit?: string; icon?: IconName; tone?: Kind; onPress?: () => void }) {
  const { c, dark } = useTheme();
  const fg = tone && tone !== 'accent' ? c[tone] : c.text;
  const body = (
    <View style={[{ flex: 1, minHeight: 96, gap: 4, padding: space.m + 2, borderRadius: radius.outer, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, justifyContent: 'space-between' }, dark ? null : lift]}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: space.s }}><Text adjustsFontSizeToFit numberOfLines={1} style={{ flexShrink: 1, fontFamily: font.heavy, fontSize: 26, lineHeight: 32, color: fg }}>{value}{unit ? <Text style={{ fontSize: type.small, color: c.text2 }}> {unit}</Text> : null}</Text>{icon ? <Icon name={icon} size={18} color={c.ink} /> : null}</View>
      <Text style={{ color: c.text2, fontSize: type.small, lineHeight: 17 }}>{label}</Text>
    </View>
  );
  return onPress ? <Pressy role="link" label={`${label}: ${value}`} onPress={onPress}>{body}</Pressy> : <View accessible accessibilityLabel={`${label}: ${value}`}>{body}</View>;
}

/** A queue or a figure as a tile with a coloured edge on top: red while something urgent waits, quiet at zero. */
export interface QueueTile { label: string; value: string | number; note?: string | null; icon?: IconName; urgent?: boolean; onPress?: () => void }
export function Queue({ label, value, note, icon, urgent, onPress }: QueueTile) {
  const { c } = useTheme();
  const red = !!urgent && value !== 0, fg = red ? c.bad : value === 0 ? c.text2 : c.text;
  // the look sits on the outer box, so the tiles of a row are as tall as each other
  const box: ViewStyle = { flexGrow: 1, minHeight: 88, borderRadius: radius.inner, borderWidth: 1, borderColor: c.line, borderTopWidth: 3, borderTopColor: red ? c.bad : brandInk.blue, backgroundColor: c.card };
  const n = String(value).length, size = n > 8 ? 15 : n > 6 ? 17 : 23; // an amount with its cents fits a third of a phone
  const body = (
    <View style={{ gap: 4, padding: space.s + 2 }}>
      {icon ? <Icon name={icon} size={20} color={red ? c.bad : c.ink} /> : null}
      <Text numberOfLines={2} style={{ color: c.text, fontSize: type.small - 1, lineHeight: 16, fontWeight: '600' }}>{label}</Text>
      <Text adjustsFontSizeToFit numberOfLines={1} style={{ fontFamily: font.heavy, fontSize: size, lineHeight: 28, color: fg }}>{value}</Text>
      {note ? <Text numberOfLines={2} style={{ color: red ? c.bad : c.text2, fontSize: type.small - 1, lineHeight: 16 }}>{note}</Text> : null}
    </View>
  );
  const said = `${label}: ${value}${note ? `. ${note}` : ''}`;
  return onPress ? <Pressy role="link" label={said} onPress={onPress} style={box}>{body}</Pressy> : <View accessible accessibilityLabel={said} style={box}>{body}</View>;
}
/** Tiles three in a row on a phone (two with larger text), six on a tablet. */
export function Queues({ tiles }: { tiles: QueueTile[] }) {
  const { columns } = useWide(), { fontScale } = useWindowDimensions();
  // four on a phone are two and two: one alone under three looks forgotten. Larger text: two in a row, so a word stays whole
  return <Tiles n={columns === 2 && tiles.length > 3 ? (tiles.length === 4 ? 4 : 6) : tiles.length === 4 || (columns === 1 && fontScale > 1.2) ? 2 : 3} gap={space.s}>{tiles.map((t) => <Queue key={t.label} {...t} />)}</Tiles>;
}
/** The dark head of a first screen, as on the site (kit ui/today): the day, the page's name, what waits, the buttons used most, then a tile a queue.
 *  Over a list or a record (`record`) the name is smaller, and its state stands under it (`children`: `HeadBadges`, a bar). */
export interface HeadProps { eyebrow?: string; title: string; lead?: string; record?: boolean; children?: ReactNode; actions?: Array<{ label: string; onPress: () => void; icon?: IconName }>; tiles?: QueueTile[] }
export function TodayHead({ eyebrow, title, lead, record, children, actions = [], tiles = [] }: HeadProps) {
  usePageTitle(title);
  return (
    <View style={{ gap: space.m, padding: space.l, borderRadius: radius.outer, backgroundColor: brandInk.night }}>
      <View style={{ gap: 2 }}>
        {eyebrow ? <Text style={{ color: brandInk.onDark2, fontSize: type.small, lineHeight: 18 }}>{eyebrow}</Text> : null}
        <Text accessibilityRole="header" maxFontSizeMultiplier={1.6} style={[headFont(font.heavy), { fontSize: record ? 26 : 34, lineHeight: record ? 33 : 41, color: brandInk.onDark }]}>{title}</Text>
        {lead ? <Text style={{ color: brandInk.onDark2, fontSize: type.small + 2, lineHeight: 21 }}>{lead}</Text> : null}
      </View>
      {children}
      {actions.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{actions.map((a, i) => (
        <Pressy key={a.label} role="link" label={a.label} onPress={a.onPress} style={{ flexGrow: 1 }}>
          <View style={{ minHeight: HIT, flexDirection: 'row', gap: space.s, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.s + 2, borderRadius: radius.pill, borderWidth: 1, borderColor: i ? brandInk.lineDark : brandInk.blue, backgroundColor: i ? brandInk.raisedDark : brandInk.blue }}>
            {a.icon ? <Icon name={a.icon} size={18} color={i ? brandInk.onDark : brandInk.black} /> : null}
            <Text numberOfLines={1} style={{ flexShrink: 1, color: i ? brandInk.onDark : brandInk.black, fontSize: type.small + 1, fontWeight: '700' }}>{a.label}</Text>
          </View>
        </Pressy>))}</View> : null}
      {tiles.length ? <Queues tiles={tiles} /> : null}
    </View>
  );
}

/** A badge on the dark head: the same one on a light ground, so its words stay easy to read. */
export function HeadBadges({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{flat(children).map((x, i) => <View key={i} style={{ borderRadius: radius.pill, backgroundColor: c.card }}>{x}</View>)}</View>;
}

/** A remote photo with a tinted placeholder and a fade in. `alt` is required ('' for decoration). */
export function Photo({ uri, alt, ratio = 4 / 3, fit = 'cover' }: { uri: string | null; alt: string; ratio?: number; fit?: 'cover' | 'contain' }) {
  const { c, reduce } = useTheme();
  const v = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  const [bad, setBad] = useState(false);
  return (
    <View style={{ aspectRatio: ratio, backgroundColor: c.surface, borderRadius: radius.inner, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
      {uri && !bad ? <Animated.View style={{ ...StyleSheet.absoluteFill, opacity: v }}><Image source={{ uri }} accessible={!!alt} accessibilityLabel={alt || undefined} onError={() => setBad(true)} onLoad={() => { if (!reduce) Animated.timing(v, { toValue: 1, duration: motion.t3, easing: ease, useNativeDriver: true }).start(); }} style={{ width: '100%', height: '100%' }} resizeMode={fit} /></Animated.View> : <Icon name="image" size={28} color={c.text2} />}
    </View>
  );
}

/** A line of text that opens something: a full 44 point target, left aligned. */
export function TextLink({ children, onPress }: { children: string; onPress: () => void }) {
  const { c } = useTheme();
  return <View style={{ flexDirection: 'row' }}><Pressy role="link" label={children} onPress={onPress}><Text style={{ color: c.ink, fontSize: type.body, lineHeight: 22, fontWeight: '600', textDecorationLine: 'underline' }}>{children}</Text></Pressy></View>;
}

/** What is coming, in its shape: lines of text, or cards when `cards` is given. */
export function Skeleton({ lines, rows, cards, height = 16 }: { lines?: number; rows?: number; cards?: number; height?: number }) {
  const { c, reduce } = useTheme();
  const v = useRef(new Animated.Value(0.55)).current;
  useEffect(() => {
    if (reduce) return;
    const a = Animated.loop(Animated.sequence([Animated.timing(v, { toValue: 1, duration: 700, easing: ease, useNativeDriver: true }), Animated.timing(v, { toValue: 0.55, duration: 700, easing: ease, useNativeDriver: true })]));
    a.start();
    return () => a.stop();
  }, [reduce, v]);
  const n = cards ?? rows ?? lines ?? 3, bar = tint(c.text2, 0.16);
  const line = (w: `${number}%`, h: number, k?: number) => <View key={k} style={{ height: h, width: w, borderRadius: 6, backgroundColor: bar }} />;
  return (
    <Animated.View accessible accessibilityRole="progressbar" accessibilityLabel="Loading" style={{ opacity: v, gap: cards || rows ? space.m : space.s + 2 }}>
      {Array.from({ length: n }, (_, i) => (cards || rows
        ? <View key={i} style={[s.card, { backgroundColor: c.card, borderColor: c.line, gap: space.m }]}>{line(i % 2 ? '45%' : '60%', 18)}{line('90%', 13)}{cards ? line('70%', 13) : null}</View>
        : line(i === n - 1 && n > 1 ? '60%' : '100%', height, i)))}
    </Animated.View>
  );
}
/** Nothing here yet: an icon, a plain sentence, and the one thing to do next when there is one. */
export function Empty({ title: words, body: more, icon = 'inbox', action, onAction }: { title: string; body?: string; icon?: IconName; action?: string; onAction?: () => void }) {
  const { c } = useTheme();
  // two sentences in one: the first is the title, the rest goes under it
  const cut = more ? -1 : words.indexOf('. ');
  const title = (cut > 0 ? words.slice(0, cut) : words).replace(/\.$/, ''), body = more ?? (cut > 0 ? words.slice(cut + 2) : undefined);
  return (
    <View style={{ paddingVertical: space.xl, paddingHorizontal: space.l, gap: space.s, alignItems: 'center' }}>
      <IconDot name={icon} size={56} />
      <Text accessibilityRole="header" style={{ marginTop: space.xs, fontFamily: font.bold, fontSize: type.h3, lineHeight: 24, textAlign: 'center', color: c.text }}>{title}</Text>
      {body ? <View style={{ maxWidth: 420 }}><P quiet center>{body}</P></View> : null}
      {action && onAction ? <View style={{ marginTop: space.s, minWidth: 200 }}><Button title={action} onPress={onAction} /></View> : null}
    </View>
  );
}
/** What stands beside a list while nothing is picked from it. */
export function NothingOpen(p: { icon: IconName; title: string; body: string }) {
  const side = useSides();
  return <View style={{ flex: 1, justifyContent: 'center', paddingRight: side.right, paddingBottom: side.bottom }}><Empty {...p} /></View>;
}
/** Loading failed: what happened and a way to try again. */
export function Failed({ text, onRetry }: { text: string; onRetry: () => void }) {
  const away = /connection|signal/i.test(text);
  return <Card><Empty icon={away ? 'wifi-off' : 'triangle-alert'} title={away ? 'You are offline' : 'That did not load'} body={text} action="Try again" onAction={onRetry} /></Card>;
}

/** A bottom sheet for pickers, filters and confirmations; a centred panel on a tablet. Scrolls when it is tall, stays above the keyboard. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const { c, reduce } = useTheme();
  const win = useWindowDimensions(), edge = useWindowEdges(), half = useFoldHalf();
  const room = win.width - edge.left - edge.right, wide = room >= 600 || half !== null;
  // half open, the panel keeps to one half of the phone and off the fold
  const part = { width: half === 'right' ? Math.min(room, win.width / 2 - edge.right) : room, height: (half === 'bottom' ? win.height / 2 : win.height - edge.top) - (wide ? edge.bottom : 0) };
  const enter = reduce ? 'none' : 'fade';
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => { if (!open) return; Keyboard.dismiss(); if (reduce) { v.setValue(1); return; } v.setValue(0); Animated.timing(v, { toValue: 1, duration: motion.t3, easing: ease, useNativeDriver: true }).start(); }, [open, reduce, v]);
  return (
    <Modal visible={open} transparent animationType={enter} onRequestClose={onClose} statusBarTranslucent supportedOrientations={['portrait', 'landscape']}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, justifyContent: half === 'bottom' || !wide ? 'flex-end' : 'center', alignItems: half === 'right' ? 'flex-end' : 'center', paddingTop: edge.top, paddingLeft: edge.left, paddingRight: edge.right, paddingBottom: wide ? edge.bottom : 0 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" style={{ ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.5)' }} onPress={onClose} />
        <Animated.View accessibilityViewIsModal style={{ width: '100%', flexShrink: 1, maxWidth: Math.min(520, part.width - (half ? space.l : 0)), maxHeight: part.height * (half ? 1 : 0.9), backgroundColor: c.card, borderTopLeftRadius: 22, borderTopRightRadius: 22, borderBottomLeftRadius: wide ? 22 : 0, borderBottomRightRadius: wide ? 22 : 0, paddingBottom: wide ? 0 : edge.bottom, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) }] }}>
          {wide ? null : <View style={{ alignSelf: 'center', width: 40, height: 5, borderRadius: 3, marginTop: space.s, backgroundColor: tint(c.text2, 0.35) }} />}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, paddingLeft: space.l, paddingRight: space.xs, paddingTop: space.xs }}><View style={{ flex: 1 }}><H2>{title}</H2></View><IconButton icon="x" label="Close" color={c.text2} onPress={onClose} /></View>
          <ScrollView keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }} contentContainerStyle={{ padding: space.l, paddingTop: space.xs, gap: space.m }}>{children}</ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
/** A heading that opens and closes what is under it: details stay behind a tap. */
export function Fold({ title, children, open: start = false, icon, detail }: { title: string; children: ReactNode; open?: boolean; icon?: IconName; detail?: string }) {
  const { c } = useTheme();
  const [open, setOpen] = useState(start);
  return (
    <Card style={{ paddingVertical: space.xs }}>
      <Pressy label={title} expanded={open} onPress={() => setOpen(!open)}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 52, paddingVertical: space.xs }}>
          {icon ? <IconDot name={icon} /> : null}
          <View style={{ flex: 1, gap: 2 }}><Text style={{ color: c.text, fontSize: type.body, lineHeight: 22, fontWeight: '700' }}>{title}</Text>{detail ? <Small>{detail}</Small> : null}</View>
          <Icon name={open ? 'chevron-up' : 'chevron-down'} size={20} color={c.text2} />
        </View>
      </Pressy>
      {open ? <View style={{ gap: space.m, paddingTop: space.xs, paddingBottom: space.m }}>{children}</View> : null}
    </Card>
  );
}

/** react-native-web draws a focus outline inside the field's own ring; phones have none. */
const noOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {};
const s = StyleSheet.create({
  btn: { minHeight: 50, flexDirection: 'row', gap: space.s, paddingHorizontal: space.m, paddingVertical: space.s, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  btnSmall: { minHeight: HIT, paddingHorizontal: space.m },
  btnText: { fontSize: type.body, lineHeight: 21, fontWeight: '700', textAlign: 'center', flexShrink: 1 },
  label: { fontSize: type.small + 1, fontWeight: '600' },
  input: { flex: 1, minWidth: 0, minHeight: 48, fontSize: type.input, paddingHorizontal: space.m, paddingVertical: space.s + 2 },
  card: { borderRadius: radius.outer, borderWidth: 1, padding: space.l, gap: space.m },
  badge: { alignSelf: 'flex-start', borderRadius: radius.pill, paddingHorizontal: space.s + 2, paddingVertical: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 56, paddingVertical: space.s + 2 }
});

whole<object>(TodayHead, CardList, Header, H1, H2, H3, P, Small, Note, SearchField, Segmented, Picks, Columns, Grid, Empty, Failed, Skeleton, Button, Eyebrow);
