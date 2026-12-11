import { Fragment, useContext, useRef } from 'react';
import { Text, View } from 'react-native';
import { Badge, Button, Card, H2, Note, P, Photo, Pressy, Reveal, Row, useTheme } from '../ui';
import { HIT, radius, space, type } from '../theme';
import { AnchorCtx, useOpen } from './anchors';
import { MapBlock } from './MapBlock';
import { Marquee, Panel, SectionHead, Showcase, SiteFooter } from './Home';
import { FORMS } from '../forms/registry';
import type { Block, Cta, RichPart } from './types';

// The page blocks (src/features/mobile/blocks.ts on the site), drawn with the kit's components. Text, images and links come from
// the server, so the app says what the website says. Each block fades in with the kit stagger (reduced motion respected).
function Ctas({ ctas }: { ctas?: Cta[] }) {
  const open = useOpen();
  return ctas?.length ? <View style={{ gap: space.s }}>{ctas.map((c) => <Button key={c.href + c.label} title={c.label} kind={c.kind === 'quiet' ? 'quiet' : 'primary'} onPress={() => open(c.href)} />)}</View> : null;
}
/** A paragraph with links inside it. */
function Rich({ parts, quiet }: { parts: RichPart[]; quiet?: boolean }) {
  const { c } = useTheme();
  const open = useOpen();
  return <Text style={{ fontSize: type.body, lineHeight: 24, color: quiet ? c.text2 : c.text }}>{parts.map((p, i) => (typeof p === 'string' ? p : <Text key={i} accessibilityRole="link" onPress={() => open(p.href)} style={{ color: c.ink, textDecorationLine: 'underline', fontWeight: '600' }}>{p.text}</Text>))}</Text>;
}

function One({ b }: { b: Block }) {
  const { c } = useTheme();
  const open = useOpen();
  switch (b.kind) {
    case 'hero': return (
      <View style={{ gap: space.m }}>
        {b.eyebrow ? <Text style={{ color: c.ink, fontSize: type.small, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' }}>{b.eyebrow}</Text> : null}
        <Text accessibilityRole="header" style={{ color: c.text, fontSize: type.display, fontWeight: '800', lineHeight: 40 }}>{b.title}</Text>
        {b.lead ? <P quiet>{b.lead}</P> : null}
        {b.image ? <Photo uri={b.image} alt={b.alt ?? ''} ratio={16 / 10} /> : null}
        <Ctas ctas={b.ctas} />
      </View>);
    case 'heading': return (
      <View style={{ gap: space.xs }}>
        {b.eyebrow ? <Text style={{ color: c.ink, fontSize: type.small, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' }}>{b.eyebrow}</Text> : null}
        {b.level === 3 ? <Text accessibilityRole="header" style={{ color: c.text, fontSize: type.h3, fontWeight: '700' }}>{b.text}</Text> : <H2>{b.text}</H2>}
      </View>);
    case 'text': return <P quiet={b.quiet}>{b.text}</P>;
    case 'list': return (
      <View style={{ gap: space.s }}>{b.items.map((t, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: space.m }}>
          <Text style={{ color: c.ink, fontWeight: '700', fontSize: type.body, minWidth: 22 }}>{b.style === 'steps' ? `${i + 1}.` : b.style === 'checks' ? '✓' : '•'}</Text>
          <Text style={{ flex: 1, color: c.text, fontSize: type.body, lineHeight: 22 }}>{t}</Text>
        </View>))}</View>);
    case 'cards': return (
      <View style={{ gap: space.m }}>{b.items.map((it) => {
        const inner = (
          <Card>
            {it.number ? <Text accessibilityElementsHidden style={{ position: 'absolute', right: 4, top: -6, color: c.surface, fontSize: 64, fontWeight: '800' }}>{it.number}</Text> : null}
            {it.icon ? <View style={{ width: 48, height: 48, borderRadius: 12, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontSize: 24 }}>{it.icon}</Text></View> : null}
            {it.image ? <Photo uri={it.image} alt="" ratio={16 / 9} /> : null}
            {it.icon ? <Text style={{ fontSize: 28 }}>{it.icon}</Text> : null}
            {it.badge ? <Badge>{it.badge}</Badge> : null}
            <Text style={{ color: c.text, fontSize: type.h3, fontWeight: '700' }}>{it.title}</Text>
            {it.body ? <P quiet>{it.body}</P> : null}
          </Card>);
        return it.href ? <Pressy key={it.title + it.href} role="link" label={it.title} onPress={() => open(it.href!)} style={{ minHeight: HIT }}>{inner}</Pressy> : <Fragment key={it.title}>{inner}</Fragment>;
      })}</View>);
    case 'table': return (
      <Card>{[b.head, ...b.rows].map((r, ri) => (
        <View key={ri} style={{ flexDirection: 'row', gap: space.s, paddingVertical: space.s, borderTopWidth: ri ? 1 : 0, borderColor: c.line }}>
          {r.map((cell, ci) => <Text key={ci} style={{ flex: 1, color: ri === 0 ? c.text2 : c.text, fontWeight: ri === 0 ? '700' : '400', fontSize: type.small + 1 }}>{cell}</Text>)}
        </View>))}</Card>);
    case 'stats': return (
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.m }}>{b.items.map((s) => (
        <View key={s.label} style={{ flexGrow: 1, flexBasis: '40%', backgroundColor: c.surface, borderRadius: radius.outer, padding: space.l }}>
          <Text style={{ color: c.ink, fontSize: type.h1, fontWeight: '800' }}>{s.value}{s.unit ? <Text style={{ fontSize: type.small, fontWeight: '600', color: c.text2 }}> {s.unit}</Text> : null}</Text><Text style={{ color: c.text2, fontSize: type.small }}>{s.label}</Text>
        </View>))}</View>);
    case 'bars': { const max = Math.max(1, b.max ?? 0, ...b.items.map((i) => i.value)); return (
      <Card>{b.title ? <Text style={{ color: c.text, fontWeight: '700', fontSize: type.body }}>{b.title}</Text> : null}
        {b.items.map((i) => (
          <View key={i.label} style={{ gap: 4 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={{ color: c.text, fontSize: type.small + 1 }}>{i.label}</Text><Text style={{ color: c.text2, fontSize: type.small + 1 }}>{i.text ?? `${i.value.toLocaleString('en-CA')}${b.unit ? ` ${b.unit}` : ''}`}</Text></View>
            <View style={{ height: 8, borderRadius: 4, backgroundColor: c.surface }}><View style={{ height: 8, borderRadius: 4, width: `${Math.max(2, (i.value / max) * 100)}%`, backgroundColor: c.ink }} /></View>
          </View>))}</Card>); }
    case 'faq': return <View style={{ gap: space.m }}>{b.items.map((f) => <Card key={f.q}><Text style={{ color: c.text, fontWeight: '700', fontSize: type.body }}>{f.q}</Text><P quiet>{f.a}</P></Card>)}</View>;
    case 'image': return <Photo uri={b.src} alt={b.alt} ratio={b.ratio ?? 16 / 9} />;
    case 'notice': return <Note kind={b.tone}>{b.text}</Note>;
    case 'cta': return (
      <Card><H2>{b.title}</H2>{b.body ? <P quiet>{b.body}</P> : null}<Ctas ctas={b.ctas} /></Card>);
    case 'links': return (
      <View>{b.title ? <H2>{b.title}</H2> : null}{b.items.map((l) => <Row key={l.href + l.label} title={l.label} detail={l.detail} onPress={() => open(l.href)} />)}</View>);
    case 'form': { const F = FORMS[b.name]; return F ? <F props={b.props} /> : <Note kind="warn">This form opens from the Request tab.</Note>; }
    case 'divider': return <View style={{ height: 1, backgroundColor: c.line }} />;
    case 'rich': return <Rich parts={b.parts} quiet={b.quiet} />;
    case 'showcase': return <Showcase b={b} />;
    case 'marquee': return <Marquee items={b.items} />;
    case 'section': return <SectionHead tag={b.tag} title={b.title} lead={b.lead} />;
    case 'panel': return <Panel b={b} />;
    case 'footer': return <SiteFooter b={b} />;
    case 'map': return <MapBlock b={b} />;
    case 'timeline': return (
      <Card>{b.items.map((t, i) => {
        const row = (
          <View style={{ flexDirection: 'row', gap: space.m, paddingVertical: space.s, borderTopWidth: i ? 1 : 0, borderColor: c.line }}>
            <Text style={{ width: 96, color: c.ink, fontWeight: '700', fontSize: type.small + 1 }}>{t.when}</Text>
            <View style={{ flex: 1 }}><Text style={{ color: c.text, fontSize: type.body, fontWeight: '600' }}>{t.title}</Text>{t.sub ? <Text style={{ color: c.text2, fontSize: type.small + 1 }}>{t.sub}</Text> : null}</View>
          </View>);
        return t.href ? <Pressy key={i} role="link" label={t.title} onPress={() => open(t.href!)} style={{ minHeight: HIT }}>{row}</Pressy> : <Fragment key={i}>{row}</Fragment>;
      })}</Card>);
  }
}

export function Blocks({ blocks }: { blocks: Block[] }) {
  const a = useContext(AnchorCtx);
  const top = useRef(0);
  return (
    <View onLayout={(e) => { top.current = e.nativeEvent.layout.y; }} style={{ gap: space.l }}>
      {blocks.map((b, i) => {
        const id = b.kind === 'section' ? b.id : undefined;
        return (
          <View key={i} onLayout={id && a ? (e) => { a.ys.set(id, top.current + e.nativeEvent.layout.y); } : undefined}>
            <Reveal i={Math.min(i, 8)}><One b={b} /></Reveal>
          </View>);
      })}
    </View>
  );
}
