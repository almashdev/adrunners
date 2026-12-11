import { useEffect, useRef } from 'react';
import { Animated, Easing, Text, View } from 'react-native';
import { Button, Pressy, useTheme } from '../ui';
import { radius, space, type } from '../theme';
import { BRAND } from '../brand';
import { LOGO, STREET, WORDMARK } from './logic';
import { setPaused, usePaused, useStill } from './motion';

// What the kit's view blocks lack, as the app's `custom` blocks (src/custom.tsx): the logo draw, the street of doors with falling
// door hangers, the dark and light brand panels and the "Pause animations" control, drawn natively from the site's own CSS.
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

/** The street under the home hero, on its own dark band. */
export function Street({ tag }: { tag?: string }) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ gap: space.l, paddingVertical: space.xl, paddingHorizontal: space.l, backgroundColor: BLACK, borderRadius: radius.outer }}>
      {[0, 3].map((row) => <View key={row} style={{ flexDirection: 'row', gap: space.l }}>{[0, 1, 2].map((c) => <House key={c} k={row + c} />)}</View>)}
      {tag ? (
        <View style={{ alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: space.s, paddingVertical: 6, paddingHorizontal: space.l, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)' }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: BLUE }} /><Text style={{ color: '#fff', fontSize: type.small + 1, fontWeight: '600' }}>{tag}</Text>
        </View>) : null}
    </View>
  );
}

type Cta = { label: string; to: string; kind?: 'primary' | 'quiet' };
const DarkButton = ({ cta, go }: { cta: Cta; go: (to: string) => void }) => (
  <Pressy role="link" label={cta.label} onPress={() => go(cta.to)}>
    <View style={{ minHeight: 52, borderRadius: 12, paddingHorizontal: space.xl, alignItems: 'center', justifyContent: 'center', backgroundColor: cta.kind === 'quiet' ? 'transparent' : BLUE_DARK, borderWidth: 1, borderColor: cta.kind === 'quiet' ? 'rgba(255,255,255,0.2)' : BLUE_DARK }}>
      <Text style={{ color: '#fff', fontSize: type.body, fontWeight: '700' }}>{cta.label}{cta.kind === 'quiet' ? '' : '  →'}</Text>
    </View>
  </Pressy>
);

/** A dark or light panel: the exclusivity card, the web add-on and the closing call to action. */
export type PanelProps = { title: string; accent?: string; body?: string; points?: Array<{ icon?: string; text: string }>; ctas?: Cta[]; dark?: boolean; logo?: boolean; tag?: string; note?: string[] };
export function Panel({ b, go }: { b: PanelProps; go: (to: string) => void }) {
  const { c } = useTheme();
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
        ? <DarkButton key={cta.label} cta={cta} go={go} />
        : <Pressy key={cta.label} role="link" label={cta.label} onPress={() => go(cta.to)}><View style={{ minHeight: 52, borderRadius: 12, borderWidth: 2, borderColor: c.text, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.xl }}><Text style={{ color: c.text, fontWeight: '700', fontSize: type.body }}>{cta.label}  →</Text></View></Pressy>))}</View> : null}
      {b.note?.length ? (
        <View style={{ backgroundColor: c.bg, borderRadius: 12, borderWidth: 1, borderColor: c.line, padding: space.l, gap: space.m }}>
          {b.note.map((t, i) => <Text key={i} style={{ color: i === 0 ? c.text : c.text2, fontSize: i === 0 ? type.h3 : type.small + 1, fontWeight: i === 0 ? '700' : '400', lineHeight: 22 }}>{t}</Text>)}
        </View>) : null}
    </View>
  );
}

/** The site footer's "Pause animations" control: one switch for every looping motion. */
export function PauseButton() {
  const paused = usePaused();
  return <Button kind="quiet" title={paused ? 'Play animations' : 'Pause animations'} onPress={() => setPaused(!paused)} />;
}
