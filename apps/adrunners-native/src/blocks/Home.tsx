import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Linking, Pressable, Text, View } from 'react-native';
import { Pressy, useTheme } from '../ui';
import { HIT, radius, space, type } from '../theme';
import { BRAND } from '../brand';
import { LOGO, MARQUEE_MS, STREET, WORDMARK } from './logic';
import { setPaused, usePaused, useStill } from './motion';
import { useOpen } from './anchors';
import type { Block, Cta } from './types';

// The home page's motion and the dark panels, drawn natively from the site's own CSS: hero logo draw, street of doors with
// falling door hangers, stat fade-up, pulsing badge, the marquee strip and the footer with "Pause animations".
const BLACK = '#0D0D0D', BLUE = '#2B92D9', BLUE_DARK = '#1872AD', LOGO_BLUE = '#0E98E6';
const ease = Easing.bezier(0.22, 1, 0.36, 1);

/** The logo: each letter settles in with the site's 40 ms stagger (line then fill), then stays. */
export function Logo({ size = 34 }: { size?: number }) {
  const still = useStill();
  const vals = useRef(WORDMARK.map(() => new Animated.Value(still ? 1 : 0))).current;
  useEffect(() => {
    if (still) { vals.forEach((v) => v.setValue(1)); return; }
    Animated.stagger(LOGO.stepMs, vals.map((v) => Animated.timing(v, { toValue: 1, duration: LOGO.lineMs + LOGO.fillMs, easing: ease, useNativeDriver: true }))).start();
  }, [still, vals]);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={BRAND.name} style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
      {WORDMARK.map(([ch, tone], i) => (
        <Animated.Text key={i} style={{ color: tone === 'brand' ? LOGO_BLUE : '#FFFFFF', fontSize: size, fontWeight: '800', letterSpacing: -0.5, opacity: vals[i]!, transform: [{ translateY: vals[i]!.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }, { scale: vals[i]!.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }] }}>{ch}</Animated.Text>
      ))}
    </View>
  );
}

function Pulse({ size = 8, color = BLUE }: { size?: number; color?: string }) {
  const still = useStill();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (still) { v.setValue(0); return; }
    const loop = Animated.loop(Animated.sequence([Animated.timing(v, { toValue: 1, duration: 1000, easing: Easing.inOut(Easing.ease), useNativeDriver: true }), Animated.timing(v, { toValue: 0, duration: 1000, easing: Easing.inOut(Easing.ease), useNativeDriver: true })]));
    loop.start();
    return () => loop.stop();
  }, [still, v]);
  return <Animated.View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, opacity: v.interpolate({ inputRange: [0, 1], outputRange: [1, 0.4] }), transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.3] }) }] }} />;
}

/** One door with a hanger that drops onto the knob, swings, holds, then lifts away: the site's street-drop loop. */
function House({ k }: { k: number }) {
  const still = useStill();
  const p = useRef(new Animated.Value(still ? 0.5 : 0)).current;
  useEffect(() => {
    if (still) { p.setValue(0.5); return; }
    p.setValue(0);
    const loop = Animated.sequence([Animated.delay(k * STREET.stepMs), Animated.loop(Animated.sequence([Animated.timing(p, { toValue: 1, duration: STREET.loopMs, easing: Easing.linear, useNativeDriver: true }), Animated.timing(p, { toValue: 0, duration: 0, useNativeDriver: true })]))]);
    loop.start();
    return () => loop.stop();
  }, [still, p, k]);
  const i = [...STREET.input];
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <View style={{ width: 0, height: 0, borderLeftWidth: 38, borderRightWidth: 38, borderBottomWidth: 24, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderBottomColor: 'rgba(255,255,255,0.1)' }} />
      <View style={{ width: '68%', aspectRatio: 3 / 5, borderTopLeftRadius: 8, borderTopRightRadius: 8, backgroundColor: '#141d26', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)', marginTop: -1 }}>
        <View style={{ position: 'absolute', right: '14%', top: '52%', width: 8, height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.55)' }} />
        <Animated.View style={{ position: 'absolute', right: '6%', top: '54%', width: 14, height: 34, borderTopLeftRadius: 3, borderTopRightRadius: 3, borderBottomLeftRadius: 6, borderBottomRightRadius: 6, backgroundColor: BLUE, opacity: p.interpolate({ inputRange: i, outputRange: [...STREET.fade] }), transform: [{ translateY: p.interpolate({ inputRange: i, outputRange: [...STREET.dropY] }) }, { rotate: p.interpolate({ inputRange: i, outputRange: STREET.turn.map((d) => `${d}deg`) }) }] }}>
          <View style={{ position: 'absolute', left: '50%', top: 4, width: 5, height: 5, marginLeft: -2.5, borderRadius: 3, backgroundColor: BLACK }} />
        </Animated.View>
      </View>
    </View>
  );
}

function Street({ tag }: { tag?: string }) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ gap: space.l, marginTop: space.l, paddingHorizontal: space.l }}>
      {[0, 3].map((row) => <View key={row} style={{ flexDirection: 'row', gap: space.l }}>{[0, 1, 2].map((c) => <House key={c} k={row + c} />)}</View>)}
      {tag ? (
        <View style={{ alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: space.s, paddingVertical: 6, paddingHorizontal: space.l, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)' }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: BLUE }} /><Text style={{ color: '#fff', fontSize: type.small + 1, fontWeight: '600' }}>{tag}</Text>
        </View>) : null}
    </View>
  );
}

function Stat({ value, label, i }: { value: string; label: string; i: number }) {
  const still = useStill();
  const v = useRef(new Animated.Value(still ? 1 : 0)).current;
  useEffect(() => { if (still) v.setValue(1); else Animated.timing(v, { toValue: 1, duration: 300, delay: i * 40, easing: ease, useNativeDriver: true }).start(); }, [still, v, i]);
  return (
    <Animated.View style={{ width: '46%', opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [20, 0] }) }] }}>
      <Text style={{ color: '#fff', fontSize: 30, fontWeight: '800', letterSpacing: -0.5 }}>{value}</Text>
      <Text style={{ color: 'rgba(255,255,255,0.5)', fontSize: type.small + 1, fontWeight: '500', marginTop: 2 }}>{label}</Text>
    </Animated.View>
  );
}

const DarkButton = ({ cta, onOpen }: { cta: Cta; onOpen: (h: string) => void }) => (
  <Pressy role="link" label={cta.label} onPress={() => onOpen(cta.href)}>
    <View style={{ minHeight: 52, borderRadius: 12, paddingHorizontal: space.xl, alignItems: 'center', justifyContent: 'center', backgroundColor: cta.kind === 'quiet' ? 'transparent' : BLUE_DARK, borderWidth: 1, borderColor: cta.kind === 'quiet' ? 'rgba(255,255,255,0.2)' : BLUE_DARK }}>
      <Text style={{ color: '#fff', fontSize: type.body, fontWeight: '700' }}>{cta.label}{cta.kind === 'quiet' ? '' : '  →'}</Text>
    </View>
  </Pressy>
);

export function Showcase({ b }: { b: Extract<Block, { kind: 'showcase' }> }) {
  const open = useOpen();
  const still = useStill();
  const glow = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (still) { glow.setValue(0); return; }
    const l = Animated.loop(Animated.sequence([Animated.timing(glow, { toValue: 1, duration: 2500, useNativeDriver: true }), Animated.timing(glow, { toValue: 0, duration: 2500, useNativeDriver: true })]));
    l.start();
    return () => l.stop();
  }, [still, glow]);
  const [w, setW] = useState(0);
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ backgroundColor: BLACK, borderRadius: radius.outer, overflow: 'hidden', paddingVertical: space.xl, gap: space.l }}>
      {w ? Array.from({ length: Math.ceil(w / 60) }, (_, i) => <View key={`v${i}`} pointerEvents="none" style={{ position: 'absolute', left: i * 60, top: 0, bottom: 0, width: 1, backgroundColor: 'rgba(255,255,255,0.04)' }} />) : null}
      <Animated.View pointerEvents="none" style={{ position: 'absolute', top: -120, right: -120, width: 320, height: 320, borderRadius: 160, backgroundColor: BLUE, opacity: glow.interpolate({ inputRange: [0, 1], outputRange: [0.12, 0.22] }) }} />
      <View style={{ paddingHorizontal: space.l, gap: space.l }}>
        <Logo />
        {b.badge ? (
          <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: space.s, paddingVertical: 8, paddingHorizontal: space.l, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)' }}>
            <Pulse /><Text style={{ color: '#fff', fontSize: type.small + 1, fontWeight: '600', letterSpacing: 0.3 }}>{b.badge}</Text>
          </View>) : null}
        <Text accessibilityRole="header" style={{ color: '#fff', fontSize: type.display, fontWeight: '800', lineHeight: 38, letterSpacing: -0.5 }}>
          {b.title.before}<Text style={{ color: BLUE }}>{b.title.accent}</Text>{b.title.after}
        </Text>
        <Text style={{ color: 'rgba(255,255,255,0.6)', fontSize: type.body + 1, lineHeight: 25, fontWeight: '500' }}>{b.lead}</Text>
        <View style={{ gap: space.m }}>{b.ctas.map((c) => <DarkButton key={c.label} cta={c} onOpen={open} />)}</View>
      </View>
      <Street tag={b.tag} />
      <View style={{ marginHorizontal: space.l, marginTop: space.s, paddingTop: space.xl, borderTopWidth: 1, borderColor: 'rgba(255,255,255,0.1)', flexDirection: 'row', flexWrap: 'wrap', rowGap: space.xl, justifyContent: 'space-between' }}>
        {b.stats.map((s, i) => <Stat key={s.label} value={s.value} label={s.label} i={i} />)}
      </View>
    </View>
  );
}

/** The strip under the hero: the doubled list scrolls in 28 s, as on the site. Hidden from screen readers (decoration). */
export function Marquee({ items }: { items: string[] }) {
  const still = useStill();
  const x = useRef(new Animated.Value(0)).current;
  const [half, setHalf] = useState(0);
  useEffect(() => {
    if (still || !half) { x.setValue(0); return; }
    x.setValue(0);
    const l = Animated.loop(Animated.timing(x, { toValue: -half, duration: MARQUEE_MS, easing: Easing.linear, useNativeDriver: true }));
    l.start();
    return () => l.stop();
  }, [still, half, x]);
  const row = (n: number) => items.map((t, i) => (
    <View key={`${n}-${i}`} style={{ flexDirection: 'row', alignItems: 'center' }}>
      <Text style={{ color: '#fff', fontSize: type.small + 1, fontWeight: '800', letterSpacing: 2, textTransform: 'uppercase' }}>{t}</Text>
      <Text style={{ color: 'rgba(255,255,255,0.5)', marginHorizontal: 22 }}>✦</Text>
    </View>));
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ backgroundColor: BLUE_DARK, borderRadius: radius.pad * 2, overflow: 'hidden', paddingVertical: space.m }}>
      <Animated.View style={{ flexDirection: 'row', alignSelf: 'flex-start', transform: [{ translateX: x }] }}>
        <View onLayout={(e) => setHalf(e.nativeEvent.layout.width)} style={{ flexDirection: 'row' }}>{row(0)}</View>
        <View style={{ flexDirection: 'row' }}>{row(1)}</View>
      </Animated.View>
    </View>
  );
}

export function SectionHead({ tag, title, lead }: { tag?: string; title: string; lead?: string }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: space.s, paddingTop: space.m }}>
      {tag ? <Text style={{ color: c.ink, fontSize: type.small, fontWeight: '700', letterSpacing: 1.5, textTransform: 'uppercase' }}>{tag}</Text> : null}
      <Text accessibilityRole="header" style={{ color: c.text, fontSize: 28, fontWeight: '800', lineHeight: 34, letterSpacing: -0.4 }}>{title}</Text>
      <View style={{ height: 3, width: 48, borderRadius: 2, backgroundColor: c.accent }} />
      {lead ? <Text style={{ color: c.text2, fontSize: type.body, lineHeight: 24, marginTop: space.s }}>{lead}</Text> : null}
    </View>
  );
}

/** A dark or light panel: the exclusivity card, the web add-on and the closing call to action. */
export function Panel({ b }: { b: Extract<Block, { kind: 'panel' }> }) {
  const { c } = useTheme();
  const open = useOpen();
  const dark = !!b.dark;
  const fg = dark ? '#fff' : c.text, soft = dark ? 'rgba(255,255,255,0.6)' : c.text2;
  return (
    <View style={{ backgroundColor: dark ? BLACK : c.card, borderRadius: radius.outer, borderWidth: dark ? 0 : 1, borderColor: c.line, padding: space.xl, gap: space.l, overflow: 'hidden' }}>
      {dark ? <View pointerEvents="none" style={{ position: 'absolute', top: -80, right: -80, width: 200, height: 200, borderRadius: 100, backgroundColor: BLUE, opacity: 0.25 }} /> : null}
      {b.logo ? <View style={{ alignItems: 'center' }}><Logo size={30} /></View> : null}
      {b.tag ? <Text style={{ color: dark ? 'rgba(255,255,255,0.4)' : c.ink, fontSize: type.small, fontWeight: '700', letterSpacing: 1.5, textTransform: 'uppercase', textAlign: b.logo ? 'center' : 'left' }}>{b.tag}</Text> : null}
      <Text accessibilityRole="header" style={{ color: fg, fontSize: b.logo ? 28 : 21, fontWeight: '800', lineHeight: b.logo ? 34 : 28, textAlign: b.logo ? 'center' : 'left' }}>{b.title}{b.accent ? <Text style={{ color: BLUE }}>{b.accent}</Text> : null}</Text>
      {b.body ? <Text style={{ color: soft, fontSize: type.body, lineHeight: 24, textAlign: b.logo ? 'center' : 'left' }}>{b.body}</Text> : null}
      {b.points?.map((p) => (
        <View key={p.text} style={{ flexDirection: 'row', gap: space.m, alignItems: 'flex-start', padding: dark ? space.m : 0, borderRadius: 12, borderWidth: dark ? 1 : 0, borderColor: 'rgba(43,146,217,0.3)', backgroundColor: dark ? 'rgba(43,146,217,0.12)' : 'transparent' }}>
          {p.icon ? <Text style={{ color: BLUE, fontWeight: '700', fontSize: type.body }}>{p.icon}</Text> : null}
          <Text style={{ flex: 1, color: dark ? 'rgba(255,255,255,0.8)' : c.text, fontSize: type.small + 1, lineHeight: 21, fontWeight: dark ? '400' : '500' }}>{p.text}</Text>
        </View>))}
      {b.ctas?.length ? <View style={{ gap: space.m }}>{b.ctas.map((cta) => (dark
        ? <DarkButton key={cta.label} cta={cta} onOpen={open} />
        : <Pressy key={cta.label} role="link" label={cta.label} onPress={() => open(cta.href)}><View style={{ minHeight: 52, borderRadius: 12, borderWidth: 2, borderColor: c.text, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.xl }}><Text style={{ color: c.text, fontWeight: '700', fontSize: type.body }}>{cta.label}  →</Text></View></Pressy>))}</View> : null}
      {b.note?.length ? (
        <View style={{ backgroundColor: c.bg, borderRadius: 12, borderWidth: 1, borderColor: c.line, padding: space.l, gap: space.m }}>
          {b.note.map((t, i) => <Text key={i} style={{ color: i === 0 ? c.text : c.text2, fontSize: i === 0 ? type.h3 : type.small + 1, fontWeight: i === 0 ? '700' : '400', lineHeight: 22 }}>{t}</Text>)}
        </View>) : null}
    </View>
  );
}

/** The site footer: links, the shared phone line, the year and the "Pause animations" control. */
export function SiteFooter({ b }: { b: Extract<Block, { kind: 'footer' }> }) {
  const open = useOpen();
  const paused = usePaused();
  const digits = (b.phone ?? '').replace(/[^\d+]/g, '');
  return (
    <View style={{ backgroundColor: '#080808', borderRadius: radius.outer, padding: space.xl, gap: space.l }}>
      <Logo size={26} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.xl }}>
        {b.links.map((l) => (
          <Pressable key={l.href + l.label} accessibilityRole="link" onPress={() => open(l.href)} style={{ minHeight: HIT, justifyContent: 'center' }}>
            <Text style={{ color: 'rgba(255,255,255,0.65)', fontSize: type.small + 1 }}>{l.label}</Text>
          </Pressable>))}
      </View>
      {digits ? <Pressable accessibilityRole="link" onPress={() => Linking.openURL(`tel:${digits}`).catch(() => {})} style={{ minHeight: HIT, justifyContent: 'center' }}><Text style={{ color: 'rgba(255,255,255,0.65)', fontSize: type.small + 1 }}>{b.phone}</Text></Pressable> : null}
      <Text style={{ color: 'rgba(255,255,255,0.55)', fontSize: type.small + 1 }}>{'©'} {new Date().getFullYear()} {b.copy}</Text>
      <Pressable accessibilityRole="button" accessibilityState={{ selected: paused }} onPress={() => setPaused(!paused)} style={{ minHeight: HIT, justifyContent: 'center' }}>
        <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: type.small + 1, textDecorationLine: 'underline' }}>{paused ? 'Play animations' : 'Pause animations'}</Text>
      </Pressable>
    </View>
  );
}
