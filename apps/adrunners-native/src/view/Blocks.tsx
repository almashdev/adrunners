import { useMemo, useState, type ReactNode } from 'react';
import { Clipboard, Linking, ScrollView, Text, View } from 'react-native';
import type { Act, Block, Field as F, Tone } from '@almash/kit/native-app/view';
import { isPicked, sizeText } from '@almash/kit/native-app/files-logic';
import { pickFile } from '@almash/kit/native-app/files';
import type { VoiceField } from '@almash/kit/dictation/spoken';
import { FormVoice } from '@almash/kit/native-app/voice-slot';
import { VisitorMap } from '@almash/kit/native-app/VisitorMap';
import { drawMarketing } from '@almash/kit/native-app/Marketing';
import { Badge, Button, Card, Chip, Empty, Eyebrow, Field, Fold, Grid, Group, H1, H2, H3, Icon, IconDot, KV, Note, Said, P, Photo, Reveal, Row, Small, Stat, SwitchRow, useTheme, useWide, type Kind } from '../ui';
import { Choice, DateField } from '../pick';
import { Tiles } from '../layout';
import { iconOf, pathIcon } from '../icon-names';
import { brandInk, font, paper, radius, space, tint, type } from '../theme';
import { fitWidths, tableWidths, type CardBlock, type RowItem } from './rows';

// Draws the server's view document (@almash/kit/native-app/view) in AdRunners' own components. The kit has a plain drawing of the same
// document; this one adds the brand look, icons for the site's glyphs, folded answers, and tablet columns.
export type Run = (a: Act, values?: Record<string, unknown>) => Promise<{ ok: boolean; message?: string }>;
export type Ctx = { go: (to: string) => void; run: Run; busy: boolean };
export type CustomBlocks = Record<string, (props: Record<string, unknown>, ctx: Ctx) => ReactNode>;
const kindOf = (t?: Tone): Kind => t ?? 'accent';

function CopyButton({ value }: { value: string }) {
  const [done, setDone] = useState(false);
  return <Button kind="quiet" small icon={done ? 'check' : 'copy'} title={done ? 'Copied' : 'Copy'} onPress={() => { Clipboard.setString(value); setDone(true); setTimeout(() => setDone(false), 2000); }} />;
}
/** A QR code from its rows of modules, on white with a border (scanners need both). */
function Qr({ rows, alt }: { rows: string[]; alt: string }) {
  const cell = Math.max(2, Math.floor(200 / Math.max(rows.length, 1)));
  return <View accessible accessibilityRole="image" accessibilityLabel={alt} style={{ alignSelf: 'center', backgroundColor: paper.white, padding: cell * 3, borderRadius: radius.inner }}>{rows.map((r, y) => <View key={y} style={{ flexDirection: 'row' }}>{[...r].map((m, x) => <View key={x} style={{ width: cell, height: cell, backgroundColor: m === '1' ? paper.black : paper.white }} />)}</View>)}</View>;
}
function FileField({ f, value, set }: { f: Extract<F, { kind: 'file' }>; value: unknown; set: (v: unknown) => void }) {
  const [problem, setProblem] = useState<string | null>(null);
  const choose = async () => { const r = await pickFile(f.accept, f.maxBytes); if (!r) return; if ('problem' in r) { setProblem(r.problem); return; } setProblem(null); set(r.file); };
  return (
    <View style={{ gap: space.s }}>
      <H3>{f.label}</H3>
      {isPicked(value) ? <Small>{`${value.name}, ${sizeText(value.size)}`}</Small> : f.hint ? <Small>{f.hint}</Small> : null}
      <Button kind="quiet" icon="upload" title={isPicked(value) ? 'Choose another file' : f.accept === 'application/pdf' ? 'Choose a PDF' : 'Choose a file'} onPress={choose} />
      {isPicked(value) ? <Button kind="ghost" title="Remove" onPress={() => set('')} /> : null}
      {problem ? <Note kind="bad">{problem}</Note> : null}
    </View>);
}
function Form({ b, run, busy }: { b: Extract<Block, { t: 'form' }>; run: Run; busy: boolean }) {
  const [v, setV] = useState<Record<string, unknown>>(() => Object.fromEntries(b.fields.map((f) => [f.id, f.kind === 'switch' ? !!f.value : (f as { value?: string }).value ?? ''])));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [tried, setTried] = useState(false);
  const missing = b.fields.filter((f) => 'required' in f && f.required && !(isPicked(v[f.id]) || String(v[f.id] ?? '').trim())).map((f) => f.label);
  const put = (id: string) => (x: unknown) => setV((o) => ({ ...o, [id]: x }));
  const send = async () => {
    setTried(true);
    if (missing.length) return;
    const r = await run(b.submit, v);
    if (r.ok) { setTried(false); setV((x) => Object.fromEntries(Object.entries(x).map(([k, y]) => [k, isPicked(y) ? '' : y]))); } // a file that went up is not sent twice
    setMsg(r.message ? { ok: r.ok, text: r.message } : null);
  };
  const one = (f: F) => {
    const val = v[f.id], str = String(val ?? '');
    if (f.kind === 'file') return <FileField key={f.id} f={f} value={val} set={put(f.id)} />;
    if (f.kind === 'switch') return <SwitchRow key={f.id} label={f.label} value={!!val} onChange={put(f.id)} />;
    if (f.kind === 'select') return <Choice key={f.id} label={f.label} value={str} onChange={put(f.id)} options={f.options.map((o) => ({ id: o.value, label: o.label }))} />;
    if (f.kind === 'date') return <DateField key={f.id} label={f.label} value={str} onChange={put(f.id)} clear={!f.required} />;
    const k = f.kind;
    return <Field key={f.id} label={f.label} value={str} onChangeText={put(f.id)} multiline={k === 'long'} secureTextEntry={k === 'password'} placeholder={f.hint}
      keyboardType={k === 'email' ? 'email-address' : k === 'number' ? 'decimal-pad' : k === 'code' ? 'number-pad' : undefined} {...(k === 'email' ? { autoComplete: 'email' } : k === 'code' ? { autoComplete: 'one-time-code' } : {})} {...(k === 'text' || k === 'long' ? {} : { autoCapitalize: 'none', autoCorrect: false })} />;
  };
  return (
    <Card>
      <FormVoice fields={b.fields as readonly VoiceField[]} values={v} onFill={(got) => setV((o) => ({ ...o, ...got }))} />
      {b.fields.map(one)}
      {tried && missing.length ? <Note kind="warn">{`Still needed: ${missing.join(', ')}.`}</Note> : null}
      {msg ? <Said ok={msg.ok}>{msg.text}</Said> : null}
      <Button title={b.submit.label} kind={b.submit.kind === 'danger' ? 'danger' : 'primary'} onPress={send} busy={busy} />
    </Card>
  );
}
export function Table({ b }: { b: Extract<Block, { t: 'table' }> }) {
  const { c } = useTheme();
  const [w, setW] = useState(0);
  const full = useMemo(() => tableWidths(b.head, b.rows), [b.head, b.rows]);
  const fit = w > 0 ? fitWidths(full, b.right ?? [], w) : full;
  const wide = !fit, cols = fit ?? full;
  const grid = [b.head, ...b.rows].map((r, y) => (
    <View key={y} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44, backgroundColor: y === 0 ? c.surface : y % 2 ? c.card : tint(c.text2, 0.04), borderTopWidth: y ? 1 : 0, borderColor: c.line }}>
      {r.map((cell, x) => <Text key={x} style={{ ...(wide ? { width: cols[x] } : { flex: cols[x] }), paddingHorizontal: space.m, paddingVertical: space.s, color: y === 0 ? c.text2 : c.text, fontSize: y === 0 ? type.small : type.small + 1, lineHeight: 19, fontWeight: y === 0 ? '700' : x === 0 ? '600' : '400', textAlign: b.right?.includes(x) ? 'right' : 'left' }}>{cell}</Text>)}
    </View>));
  return <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ borderWidth: 1, borderColor: c.line, borderRadius: radius.outer, overflow: 'hidden', backgroundColor: c.card }}>{wide ? <ScrollView horizontal showsHorizontalScrollIndicator keyboardShouldPersistTaps="handled"><View>{grid}</View></ScrollView> : grid}</View>;
}
function Bars({ b }: { b: Extract<Block, { t: 'bars' }> }) {
  const { c } = useTheme();
  const max = b.max ?? Math.max(1, ...b.items.map((x) => x.value));
  return <View style={{ gap: space.m }}>{b.items.map((x, j) => (
    <View key={j} accessible accessibilityLabel={`${x.label}, ${x.text ?? x.value}`} style={{ gap: 5 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.m }}><Text style={{ color: c.text, fontSize: type.small + 1, fontWeight: '600', flexShrink: 1 }}>{x.label}</Text><Text style={{ color: c.text2, fontSize: type.small + 1 }}>{x.text ?? String(x.value)}</Text></View>
      <View style={{ height: 10, borderRadius: 5, backgroundColor: tint(c.text2, 0.13), overflow: 'hidden' }}><View style={{ height: 10, borderRadius: 5, width: `${Math.max(2, Math.min(100, (x.value / max) * 100))}%`, backgroundColor: x.tone && x.tone !== 'accent' ? c[x.tone] : c.ink }} /></View>
    </View>))}</View>;
}
function CardBody({ b, ctx, custom }: { b: CardBlock; ctx: Ctx; custom?: CustomBlocks }) {
  const icon = iconOf(b.icon);
  const { c } = useTheme();
  return (
    <Card onPress={b.to ? () => ctx.go(b.to!) : undefined} style={{ flexGrow: 1 }}>
      {b.icon || b.number ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          {icon ? <IconDot name={icon} size={44} /> : b.icon ? <Text accessible={false} style={{ fontSize: 26 }}>{b.icon}</Text> : <View />}
          {b.number ? <Text accessible={false} style={{ fontFamily: font.heavy, color: tint(c.ink, 0.55), fontSize: type.h2 }}>{b.number}</Text> : null}
        </View>) : null}
      <View style={{ gap: 6 }}><Draw blocks={b.blocks} ctx={ctx} custom={custom} tight /></View>
      {b.to ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 'auto' }}><Text style={{ color: c.ink, fontSize: type.small + 1, fontWeight: '700' }}>Open</Text><Icon name="arrow-right" size={15} color={c.ink} stroke={2.4} /></View> : null}
    </Card>);
}
const outside = (to: string) => /^(https?:|mailto:|tel:)/.test(to);

function One({ b, ctx, custom, tight }: { b: Block; ctx: Ctx; custom?: CustomBlocks; tight?: boolean }): ReactNode {
  const { c } = useTheme();
  const { cls } = useWide();
  const { go, run, busy } = ctx;
  switch (b.t) {
    case 'h1': return <View style={{ gap: 6 }}>{b.eyebrow ? <Eyebrow>{b.eyebrow}</Eyebrow> : null}<H1>{b.text}</H1></View>;
    case 'h2': return <View style={{ gap: 6, paddingTop: tight ? 0 : space.s }}>{b.eyebrow ? <Eyebrow>{b.eyebrow}</Eyebrow> : null}<H2>{b.text}</H2></View>;
    case 'h3': return <H3>{b.text}</H3>;
    case 'p': return <P>{b.text}</P>;
    case 'quiet': return <P quiet>{b.text}</P>;
    case 'note': return <Note kind={kindOf(b.tone)}>{b.text}</Note>;
    case 'badges': return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{b.items.map((x, j) => <Badge key={j} kind={kindOf(x.tone)}>{x.text}</Badge>)}</View>;
    case 'kv': return <View>{b.rows.map(([k, v], j) => <KV key={j} k={k} v={v} last={j === b.rows.length - 1} />)}</View>;
    case 'list': return b.items.length ? (
      <Group title={b.title}>{b.items.map((x, j) => <Row key={x.id} title={x.title} detail={x.detail} trailing={x.trailing} icon={(x.to && pathIcon(x.to)) || undefined} badge={x.badge ? <Badge kind={kindOf(x.badge.tone)}>{x.badge.text}</Badge> : undefined} last={j === b.items.length - 1} outside={!!x.to && outside(x.to)} onPress={x.to ? () => go(x.to!) : undefined} />)}</Group>)
      : <Card>{b.title ? <H2>{b.title}</H2> : null}<Empty title={b.empty ?? 'Nothing here yet'} /></Card>;
    case 'image': return <Photo uri={b.src} alt={b.alt} ratio={b.ratio} fit={b.fit === 'contain' ? 'contain' : 'cover'} />;
    case 'button': return <Button title={b.label} kind={b.kind === 'quiet' ? 'quiet' : b.act?.kind === 'danger' ? 'danger' : 'primary'} onPress={() => (b.act ? run(b.act) : b.to ? go(b.to) : undefined)} busy={busy && !!b.act} />;
    case 'form': return <Form b={b} run={run} busy={busy} />;
    case 'card': return <CardBody b={b} ctx={ctx} custom={custom} />;
    case 'chips': return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{b.items.map((x) => <Chip key={x.to} role="link" on={x.on} label={x.label} onPress={() => go(x.to)} />)}</View>;
    case 'steps': return (
      <Card>{b.items.map((x, j) => (
        <View key={j} style={{ flexDirection: 'row', gap: space.m }}>
          <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: tint(c.ink, 0.13) }}><Text style={{ color: c.ink, fontWeight: '700', fontSize: type.small }}>{j + 1}</Text></View>
          <View style={{ flex: 1, gap: 2, paddingTop: 3 }}><Text style={{ color: c.text, fontSize: type.body, lineHeight: 22, fontWeight: '600' }}>{x.title}</Text>{x.text ? <P quiet>{x.text}</P> : null}</View>
        </View>))}</Card>);
    case 'stats': return <Grid min={cls === 'compact' ? 140 : 170}>{b.items.map((x, j) => <Stat key={j} label={x.label} value={x.value} unit={x.unit} tone={x.tone} />)}</Grid>;
    case 'faq': return <View style={{ gap: space.s }}>{b.items.map((x, j) => <Fold key={j} title={x.q} open={j === 0}><P quiet>{x.a}</P></Fold>)}</View>;
    case 'code': return <Card><Text selectable style={{ color: c.text, fontFamily: 'Courier', fontSize: type.small, lineHeight: 19 }}>{b.text}</Text>{b.copy ? <CopyButton value={b.text} /> : null}</Card>;
    case 'map': return <VisitorMap b={b} />;
    case 'hero': return (
      <View style={{ gap: space.m, paddingTop: space.xs }}>
        {b.eyebrow ? <Eyebrow>{b.eyebrow}</Eyebrow> : null}
        <Text accessibilityRole="header" maxFontSizeMultiplier={1.5} style={{ fontFamily: font.heavy, color: c.text, letterSpacing: -0.8, fontSize: cls === 'compact' ? 34 : type.display + 4, lineHeight: cls === 'compact' ? 40 : 47 }}>{b.title}</Text>
        {b.lead ? <Text style={{ color: c.text2, fontSize: type.body + 1, lineHeight: 26, maxWidth: 680 }}>{b.lead}</Text> : null}
        {b.image ? <Photo uri={b.image} alt={b.alt ?? ''} ratio={cls === 'compact' ? 4 / 3 : 16 / 7} /> : null}
        {b.ctas?.length ? <Ctas list={b.ctas} go={go} /> : null}
      </View>);
    case 'showcase': return (
      <View style={{ gap: space.l, padding: cls === 'compact' ? space.xl : space.xxl, borderRadius: radius.outer + 6, overflow: 'hidden', backgroundColor: b.dark ? brandInk.black : c.card, borderWidth: b.dark ? 0 : 1, borderColor: c.line }}>
        {b.dark ? <View pointerEvents="none" style={{ position: 'absolute', top: -120, right: -100, width: 280, height: 280, borderRadius: 140, backgroundColor: brandInk.blue, opacity: 0.22 }} /> : null}
        {b.badge ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, alignSelf: 'flex-start', paddingVertical: 7, paddingHorizontal: space.m, borderRadius: 999, borderWidth: 1, borderColor: b.dark ? brandInk.lineDark : c.line }}><View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: brandInk.blue }} /><Text style={{ color: b.dark ? brandInk.onDark : c.text, fontSize: type.small, fontWeight: '600' }}>{b.badge}</Text></View> : null}
        <Text accessibilityRole="header" maxFontSizeMultiplier={1.4} style={{ fontFamily: font.heavy, letterSpacing: -1, color: b.dark ? brandInk.onDark : c.text, fontSize: cls === 'compact' ? type.display : type.hero, lineHeight: cls === 'compact' ? 42 : 58, maxWidth: 720 }}>{b.title.before}<Text style={{ color: brandInk.blue }}>{b.title.accent}</Text>{b.title.after}</Text>
        <Text style={{ color: b.dark ? brandInk.onDark2 : c.text2, fontSize: type.body + 1, lineHeight: 26, maxWidth: 620 }}>{b.lead}</Text>
        <Ctas list={b.ctas} go={go} onDark={b.dark} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: space.l, columnGap: space.xl, paddingTop: space.l, borderTopWidth: 1, borderColor: b.dark ? brandInk.lineDark : c.line }}>{b.stats.map((x, j) => (
          <View key={j} accessible accessibilityLabel={`${x.value} ${x.label}`} style={{ minWidth: cls === 'compact' ? '40%' : 130, flexGrow: 1, flexBasis: cls === 'compact' ? '40%' : 130 }}><Text style={{ fontFamily: font.heavy, color: b.dark ? brandInk.onDark : c.text, fontSize: 26 }}>{x.value}</Text><Text style={{ color: b.dark ? brandInk.onDark2 : c.text2, fontSize: type.small, lineHeight: 18 }}>{x.label}</Text></View>))}</View>
      </View>);
    case 'footer': return (
      <View style={{ gap: space.m, paddingTop: space.l, borderTopWidth: 1, borderColor: c.line }}>
        {b.phone ? <Button kind="quiet" icon="phone" title={`Call ${b.phone}`} onPress={() => go(`tel:${b.phone!.replace(/[^+\d]/g, '')}`)} /> : null}
        <Fold title="More from AdRunners" icon="menu"><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{[...b.links, ...(b.rows ?? []).flat()].map((x) => <Chip key={x.to + x.label} role="link" label={x.label} onPress={() => go(x.to)} />)}</View></Fold>
        <Small>{b.copy}</Small>
      </View>);
    case 'marquee': case 'places': case 'timeline': return drawMarketing(b, 0, go);
    case 'table': return <Table b={b} />;
    case 'bars': return tight ? <Bars b={b} /> : <Card><Bars b={b} /></Card>;
    case 'divider': return <View accessibilityElementsHidden importantForAccessibility="no" style={{ height: 1, backgroundColor: c.line }} />;
    case 'rich': return <Text style={{ fontSize: type.body, lineHeight: 25, color: b.quiet ? c.text2 : c.text }}>{b.parts.map((x, j) => (x.to
      ? <Text key={j} accessibilityRole="link" onPress={() => (outside(x.to!) ? void Linking.openURL(x.to!).catch(() => {}) : go(x.to!))} style={{ color: c.ink, fontWeight: x.bold ? '700' : '600', textDecorationLine: 'underline' }}>{x.text}</Text>
      : <Text key={j} style={{ fontWeight: x.bold ? '700' : '400' }}>{x.text}</Text>))}</Text>;
    case 'section': return <View style={{ gap: space.s, paddingTop: space.xl }}>{b.eyebrow ? <Eyebrow>{b.eyebrow}</Eyebrow> : null}<Text accessibilityRole="header" maxFontSizeMultiplier={1.5} style={{ fontFamily: font.heavy, letterSpacing: -0.5, color: c.text, fontSize: cls === 'compact' ? 26 : 34, lineHeight: cls === 'compact' ? 32 : 42 }}>{b.title}</Text>{b.lead ? <P quiet>{b.lead}</P> : null}</View>;
    case 'panel': return (
      <View style={{ gap: space.m, padding: space.l + 4, borderRadius: radius.outer, backgroundColor: b.tone && b.tone !== 'accent' ? tint(c[b.tone], 0.08) : c.surface }}>{b.title ? <H2>{b.title}</H2> : null}<Draw blocks={b.blocks} ctx={ctx} custom={custom} tight /></View>);
    case 'bullets': return <View style={{ gap: space.s }}>{b.items.map((x, j) => <View key={j} style={{ flexDirection: 'row', gap: space.m }}><View style={{ width: 18, paddingTop: b.style === 'checks' ? 3 : 9, alignItems: 'center' }}>{b.style === 'checks' ? <Icon name="check" size={18} color={c.ink} stroke={2.6} /> : <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c.ink }} />}</View><Text style={{ flex: 1, color: c.text, fontSize: type.body, lineHeight: 24 }}>{x}</Text></View>)}</View>;
    case 'custom': { const f = custom?.[b.key]; return f ? f(b.props ?? {}, ctx) : <Note kind="warn">This part is not in this version of the app. Update the app.</Note>; }
    case 'qr': return <Qr rows={b.rows} alt={b.alt} />;
    default: return null; // a block a newer site sends: the rest of the page still shows
  }
}
export function Ctas({ list, go, onDark }: { list: { label: string; to: string; kind?: 'primary' | 'quiet' }[]; go: (to: string) => void; onDark?: boolean }) {
  const { cls } = useWide();
  return <View style={{ flexDirection: cls === 'compact' ? 'column' : 'row', gap: space.m }}>{list.map((x) => <Button key={x.to + x.label} kind={x.kind === 'quiet' ? 'quiet' : 'primary'} onDark={onDark} title={x.label} trail={x.kind === 'quiet' ? undefined : 'arrow-right'} onPress={() => go(x.to)} />)}</View>;
}
/** Blocks one under the other. `tight` is the spacing inside a card. */
export function Draw({ blocks, ctx, custom, tight }: { blocks: Block[]; ctx: Ctx; custom?: CustomBlocks; tight?: boolean }) {
  return <>{blocks.map((b, i) => <One key={i} b={b} ctx={ctx} custom={custom} tight={tight} />)}</>;
}
/** One row of a page: a block, or a run of cards in columns. */
export function PageRow({ row, ctx, custom }: { row: RowItem; ctx: Ctx; custom?: CustomBlocks }) {
  const { columns } = useWide();
  if (!row.cards) return row.block ? <One b={row.block} ctx={ctx} custom={custom} /> : null;
  const n = Math.min(columns === 1 ? 1 : row.cards.length % 3 === 0 ? 3 : 2, row.cards.length);
  return <Tiles n={n}>{row.cards.map((b, i) => <Reveal key={i} i={i} style={{ flexGrow: 1 }}><CardBody b={b} ctx={ctx} custom={custom} /></Reveal>)}</Tiles>;
}
