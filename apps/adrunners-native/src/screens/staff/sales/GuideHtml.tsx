import type { ReactNode } from 'react';
import { Linking, Text, View } from 'react-native';
import { BRAND } from '../../../brand';
import { go } from '../../../nav';
import { H2, P, Photo, useTheme } from '../../../ui';
import { radius, space, type } from '../../../theme';
import { findEl, isEl, kidsOf, parseHtml, styleOf, textOf, type HNode } from './sales';

type El = Extract<HNode, { tag: string }>;
const src = (s: string) => (/^https?:/.test(s) ? s : `${BRAND.site}${s.startsWith('/') ? '' : '/'}${s}`);

/** The guide's HTML (the kit's guide Markdown makes a small, closed set of tags) drawn as native text, lists, boxes, tables, flows and pictures. */
export function GuideHtml({ html }: { html: string }) {
  return <View style={{ gap: space.m }}>{parseHtml(html).map((n, i) => <Block key={i} n={n} />)}</View>;
}

function Inline({ nodes, base }: { nodes: HNode[]; base?: object }): ReactNode {
  const { c } = useTheme();
  return nodes.map((n, i) => {
    if (!isEl(n)) return <Text key={i}>{n.text}</Text>;
    if (n.tag === 'b' || n.tag === 'strong') return <Text key={i} style={{ fontWeight: '700' }}><Inline nodes={n.kids} /></Text>;
    if (n.tag === 'em' || n.tag === 'i') return <Text key={i} style={{ fontStyle: 'italic' }}><Inline nodes={n.kids} /></Text>;
    if (n.tag === 'code' || n.cls.includes('gd-url')) return <Text key={i} style={{ fontFamily: 'Courier', backgroundColor: c.surface }}>{textOf(n)}</Text>;
    if (n.tag === 'a') {
      const href = n.attrs.href ?? '';
      return <Text key={i} accessibilityRole="link" style={{ color: c.accentInk, textDecorationLine: 'underline' }} onPress={() => (/^https?:|^mailto:|^tel:/.test(href) && !href.startsWith(BRAND.site) ? Linking.openURL(href) : go(href.replace(BRAND.site, '')))}><Inline nodes={n.kids} /></Text>;
    }
    if (n.tag === 'br') return <Text key={i}>{'\n'}</Text>;
    return <Text key={i} style={base}><Inline nodes={n.kids} /></Text>;
  });
}

function Figure({ n }: { n: El }) {
  const { c } = useTheme();
  const img = findEl(n, 'img');
  if (!img) return null;
  const w = Number(img.attrs.width), h = Number(img.attrs.height);
  const overlays = (function walk(x: HNode): El[] { return isEl(x) ? [...(x.cls.includes('gd-pin') || x.cls.includes('gd-hl') ? [x] : []), ...x.kids.flatMap(walk)] : []; })(n);
  const cap = kidsOf(n, 'figcaption')[0];
  return (
    <View style={{ gap: space.xs }}>
      <View>
        <Photo uri={src(img.attrs.src ?? '')} alt={img.attrs.alt ?? ''} ratio={w && h ? w / h : 4 / 3} />
        {overlays.map((o, i) => {
          const s = styleOf(o.attrs.style);
          return o.cls.includes('gd-pin')
            ? <View key={i} accessible={false} style={{ position: 'absolute', left: s.left as never, top: s.top as never, width: 22, height: 22, borderRadius: 11, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: c.onInk, fontSize: type.tiny, fontWeight: '700' }}>{textOf(o)}</Text></View>
            : <View key={i} accessible={false} style={{ position: 'absolute', left: s.left as never, top: s.top as never, width: s.width as never, height: s.height as never, borderWidth: 2, borderColor: c.accentInk, borderRadius: 4 }} />;
        })}
      </View>
      {cap ? <Text style={{ color: c.text2, fontSize: type.small }}><Inline nodes={cap.kids} /></Text> : null}
    </View>
  );
}

function Block({ n }: { n: HNode }): ReactNode {
  const { c } = useTheme();
  if (!isEl(n)) return n.text.trim() ? <P>{n.text}</P> : null;
  const kids = (): ReactNode => n.kids.map((k, i) => <Block key={i} n={k} />);
  switch (n.tag) {
    case 'section': return <View style={{ gap: space.s }}>{kids()}</View>;
    case 'h1': case 'h2': return <H2>{textOf(n)}</H2>;
    case 'h3': return <Text accessibilityRole="header" style={{ color: c.text, fontSize: type.body, fontWeight: '700' }}>{textOf(n)}</Text>;
    case 'p': return <Text style={{ color: c.text, fontSize: type.body, lineHeight: 22 }}><Inline nodes={n.kids} /></Text>;
    case 'ul': return <View style={{ gap: space.xs }}>{kidsOf(n, 'li').map((li, i) => <View key={i} style={{ flexDirection: 'row', gap: space.s }}><Text style={{ color: c.text }}>{'•'}</Text><Text style={{ flex: 1, color: c.text, fontSize: type.body, lineHeight: 22 }}><Inline nodes={li.kids} /></Text></View>)}</View>;
    case 'ol': {
      const flow = n.cls.includes('gd-flow');
      return (
        <View style={{ gap: space.s }}>
          {kidsOf(n, 'li').map((li, i) => {
            const t = li.kids.filter(isEl).find((k) => k.cls.includes('gd-t'));
            return (
              <View key={i} style={{ flexDirection: 'row', gap: space.m }}>
                <View accessible={false} style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: c.onInk, fontWeight: '700', fontSize: 13 }}>{i + 1}</Text></View>
                <View style={{ flex: 1 }}>{flow ? <><Text style={{ color: c.text, fontSize: type.body, fontWeight: '600' }}>{textOf(kidsOf(li, 'span')[0] ?? li)}</Text><Text style={{ color: c.text2, fontSize: type.small }}>{textOf(kidsOf(li, 'em')[0] ?? { text: '' })}</Text></> : <Text style={{ color: c.text, fontSize: type.body, lineHeight: 22 }}><Inline nodes={t ? t.kids : li.kids} /></Text>}</View>
              </View>);
          })}
        </View>);
    }
    case 'aside': {
      const lbl = kidsOf(n, 'span', 'gd-lbl')[0];
      const body = kidsOf(n, 'div')[0];
      const warn = n.cls.includes('gd-box--warn');
      return (
        <View style={{ borderRadius: radius.inner, padding: space.m, borderWidth: 1, borderColor: warn ? c.warn : c.line, backgroundColor: c.surface, gap: space.xs }}>
          {lbl ? <Text style={{ color: warn ? c.warn : c.text2, fontSize: type.small, fontWeight: '700' }}>{textOf(lbl)}</Text> : null}
          <Text style={{ color: c.text, fontSize: type.body, lineHeight: 22 }}><Inline nodes={body ? body.kids : n.kids} /></Text>
        </View>);
    }
    case 'table': {
      const rows = (function rs(x: HNode): El[] { return isEl(x) ? [...(x.tag === 'tr' ? [x] : []), ...x.kids.flatMap(rs)] : []; })(n);
      return (
        <View style={{ borderWidth: 1, borderColor: c.line, borderRadius: radius.inner, overflow: 'hidden' }}>
          {rows.map((r, i) => <View key={i} style={{ padding: space.s, gap: 2, borderTopWidth: i ? 1 : 0, borderColor: c.line, backgroundColor: r.kids.some((k) => isEl(k) && k.tag === 'th') ? c.surface : c.card }}>
            {r.kids.filter(isEl).map((cell, j) => <Text key={j} style={{ color: c.text, fontSize: type.small, fontWeight: cell.tag === 'th' ? '700' : '400' }}><Inline nodes={cell.kids} /></Text>)}
          </View>)}
        </View>);
    }
    case 'figure': return <Figure n={n} />;
    case 'div': case 'span': case 'main': case 'article': return <View style={{ gap: space.s }}>{kids()}</View>;
    default: return <Text style={{ color: c.text, fontSize: type.body }}><Inline nodes={n.kids} /></Text>;
  }
}
