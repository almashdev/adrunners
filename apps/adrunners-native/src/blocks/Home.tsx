import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Text, View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { Button, Pressy, useTheme } from '../ui';
import { radius, space, type } from '../theme';
import { BRAND } from '../brand';
import { HOUSES, LOGO, pickRun, requestPath, STREET, WORDMARK, type Quick } from './logic';
import { Chips } from '../screens/account/controls';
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

/** One house of the street, drawn as on the website: the hanger drops onto the knob, swings, holds, then lifts away. */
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
  const i = [...STREET.input], h = HOUSES[k % HOUSES.length]!, odd = k % 2 === 1;
  return (
    <View style={{ flex: 1, aspectRatio: 120 / 112 }}>
      <Svg width="100%" height="100%" viewBox="0 0 120 112">
        <Path d={odd ? 'M6 50 60 12l54 38z' : 'M4 48 34 18h52l30 30z'} fill={h.roof} />
        <Rect x={12} y={48} width={96} height={64} fill={h.wall} />
        <Rect x={odd ? 20 : 72} y={60} width={28} height={22} rx={1.5} fill="#ffdf9a" opacity={k % 4 === 2 ? 0.25 : 0.85} />
        <Path d={`M${odd ? 34 : 86} 60v22M${odd ? 20 : 72} 71h28`} stroke={h.wall} strokeWidth={2} />
        <Rect x={odd ? 66 : 30} y={64} width={26} height={48} rx={1.5} fill={h.door} />
        <Circle cx={odd ? 87 : 51} cy={90} r={1.8} fill="#fff" />
      </Svg>
      <Animated.View style={{ position: 'absolute', left: odd ? '69%' : '39%', top: '78%', width: '8%', height: '16%', borderRadius: 2, backgroundColor: '#fff', overflow: 'hidden', justifyContent: 'center', opacity: p.interpolate({ inputRange: i, outputRange: [...STREET.fade] }), transform: [{ translateY: p.interpolate({ inputRange: i, outputRange: [...STREET.dropY] }) }, { rotate: p.interpolate({ inputRange: i, outputRange: STREET.turn.map((d) => `${d}deg`) }) }] }}>
        <View style={{ height: '38%', backgroundColor: BLUE }} />
      </Animated.View>
    </View>
  );
}

export type Trade = { id: string; name: string; head: string[]; offer: string; small: string; a: string; b: string; ink: string };
const CARD = 'M12 0H106L97.4 23.3A27 27 0 1 0 101.3 27.4L112 0H148A12 12 0 0 1 160 12V348A12 12 0 0 1 148 360H12A12 12 0 0 1 0 348V12A12 12 0 0 1 12 0Z';
/** A 4 x 9 inch door hanger with its hook cut: the website's sample designs. */
function Hanger({ t }: { t: Trade }) {
  const size = Math.max(...t.head.map((h) => h.length)) > 10 ? 20 : 25;
  return (
    <Svg width="100%" height="100%" viewBox="0 0 160 360">
      <Defs><LinearGradient id={`h-${t.id}`} x1="0" y1="0" x2="0.35" y2="1"><Stop offset="0" stopColor={t.a} /><Stop offset="1" stopColor={t.b} /></LinearGradient></Defs>
      <Path d={CARD} fill={`url(#h-${t.id})`} />
      <Path d="M0 252h160v96a12 12 0 0 1-12 12H12a12 12 0 0 1-12-12z" fill="#fff" />
      <G fill={t.ink}>
        <SvgText x={16} y={92} fontSize={9.5} fontWeight="700" opacity={0.85}>YOUR BUSINESS</SvgText>
        <SvgText x={16} y={122} fontSize={size} fontWeight="800">{t.head[0]}</SvgText>
        <SvgText x={16} y={124 + size} fontSize={size} fontWeight="800">{t.head[1]}</SvgText>
        <Circle cx={80} cy={204} r={30} opacity={0.18} />
      </G>
      <SvgText x={14} y={281} fontSize={20} fontWeight="800" fill={BLACK}>{t.offer}</SvgText>
      <SvgText x={14} y={297} fontSize={9.5} fontWeight="600" fill="#5b5650">{t.small}</SvgText>
      <SvgText x={14} y={338} fontSize={17} fontWeight="800" fill={t.b}>555 0100</SvgText>
    </Svg>
  );
}

/** The hero picture: a hanger on a front door that swings as it is hung. A tap on a trade shows that design. */
function Door({ trades }: { trades: Trade[] }) {
  const still = useStill();
  const [i, setI] = useState(0); const [auto, setAuto] = useState(true);
  const swing = useRef(new Animated.Value(still ? 1 : 0)).current;
  useEffect(() => {
    if (still) { swing.setValue(1); return; }
    swing.setValue(0);
    const a = Animated.timing(swing, { toValue: 1, duration: 1600, easing: Easing.linear, useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [i, still, swing]);
  useEffect(() => {
    if (still || !auto) return;
    const t = setInterval(() => setI((n) => (n + 1) % trades.length), 4800);
    return () => clearInterval(t);
  }, [still, auto, trades.length]);
  const t = trades[i] ?? trades[0];
  if (!t) return null;
  const at = [0, 0.18, 0.36, 0.56, 0.78, 1];
  return (
    <View style={{ gap: space.m }}>
      <View accessible accessibilityRole="image" accessibilityLabel={`A front door with a 4 by 9 inch door hanger on the handle. Sample design for a ${t.name.toLowerCase()}.`} style={{ height: 330, borderRadius: 16, overflow: 'hidden', backgroundColor: '#1d303d', alignItems: 'center' }}>
        <View style={{ position: 'absolute', left: 0, top: 18, width: '58%', height: 120, borderTopRightRadius: 6, borderBottomRightRadius: 6, borderWidth: 1, borderColor: 'rgba(255,255,255,0.09)', backgroundColor: '#14222d' }} />
        <View style={{ position: 'absolute', left: 0, top: 158, width: '58%', height: 220, borderTopRightRadius: 6, borderWidth: 1, borderColor: 'rgba(255,255,255,0.09)', backgroundColor: '#14222d' }} />
        <View style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: '17%', backgroundColor: '#c9c2b5', borderLeftWidth: 12, borderLeftColor: '#f7f4ee' }} />
        <View style={{ marginTop: 26, width: 128, height: 288 }}>
          <View style={{ position: 'absolute', left: 38, top: 8, width: 38, height: 38, borderRadius: 19, backgroundColor: '#8a672a' }} />
          <Animated.View style={{ width: 128, height: 288, transformOrigin: '45% 27px', transform: [{ rotate: swing.interpolate({ inputRange: at, outputRange: ['9deg', '-6deg', '4deg', '-2deg', '1deg', '0deg'] }) }] }}><Hanger t={t} /></Animated.View>
          <View style={{ position: 'absolute', left: 43, top: 13, width: 28, height: 28, borderRadius: 14, backgroundColor: '#e6c36f', borderWidth: 3, borderColor: '#b98f3d' }} />
        </View>
      </View>
      <Text style={{ color: 'rgba(255,255,255,0.65)', fontSize: type.small }}>Sample designs, drawn to size on a 4 x 9 inch card</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        {trades.map((x, n) => (
          <Pressy key={x.id} role="button" label={x.name} onPress={() => { setI(n); setAuto(false); }}>
            <View style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: space.l, borderRadius: 999, borderWidth: 1, borderColor: n === i ? '#fff' : 'rgba(255,255,255,0.25)', backgroundColor: n === i ? '#fff' : 'transparent' }}><Text style={{ color: n === i ? BLACK : 'rgba(255,255,255,0.85)', fontWeight: '600', fontSize: type.small + 1 }}>{x.name}</Text></View>
          </Pressy>))}
      </View>
    </View>
  );
}

/** Area and industry in, the next open run and a price out, then the request form with both filled in (the site's quick start). */
function QuickStart({ q, go }: { q: Quick; go: (to: string) => void }) {
  const { c } = useTheme();
  const [slug, setSlug] = useState(q.areas[0]?.slug ?? ''); const [industry, setIndustry] = useState('');
  const area = q.areas.find((a) => a.slug === slug);
  if (!area) return null;
  const run = pickRun(area, industry);
  return (
    <View style={{ backgroundColor: c.card, borderRadius: 16, padding: space.l, gap: space.l }}>
      <Text accessibilityRole="header" style={{ color: c.text, fontSize: type.h3, fontWeight: '800' }}>{q.title}</Text>
      <Chips label={q.area} value={slug} onChange={setSlug} options={q.areas.map((a) => ({ id: a.slug, label: a.name }))} />
      <Chips label={q.industry} value={industry} onChange={setIndustry} options={q.industries.map((x) => ({ id: x.id, label: x.name }))} />
      <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', gap: space.m, alignItems: 'center', backgroundColor: c.bg, borderRadius: 12, padding: space.m }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.text, fontWeight: '700', fontSize: type.body }}>{run ? `Next run: ${run.day}` : `No open date in ${area.name} yet`}</Text>
          <Text style={{ color: c.text2, fontSize: type.small + 1 }}>{run ? `${run.open} of ${run.capacity} slots open` : 'Ask and we suggest one'}</Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}><Text style={{ color: c.text2, fontSize: type.small }}>About</Text><Text style={{ color: c.text, fontSize: 24, fontWeight: '800' }}>${area.price.toLocaleString('en-CA')}</Text></View>
      </View>
      <Button title={q.cta} onPress={() => go(requestPath(area.slug, run?.id, industry, q.qty))} />
      <Text style={{ color: c.text2, fontSize: type.small, lineHeight: 18 }}>{q.line}</Text>
    </View>
  );
}

/** Under the home hero, on its own dark band: the quick start, the hanger on a door and the street of eight houses. */
export function Street({ tag, trades = [], quick, go }: { tag?: string; trades?: Trade[]; quick?: Quick; go: (to: string) => void }) {
  return (
    <View style={{ gap: space.xl, paddingVertical: space.xl, paddingHorizontal: space.l, backgroundColor: BLACK, borderRadius: radius.outer }}>
      {quick ? <QuickStart q={quick} go={go} /> : null}
      {trades.length ? <Door trades={trades} /> : null}
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ gap: space.m }}>
        {[0, 4].map((row) => <View key={row} style={{ flexDirection: 'row', gap: space.s, borderBottomWidth: 2, borderBottomColor: 'rgba(255,255,255,0.18)' }}>{[0, 1, 2, 3].map((n) => <House key={n} k={row + n} />)}</View>)}
      </View>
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
