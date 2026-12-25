import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { go } from '../../nav';
import { Button, Field, H1, Note, P, success, useTheme } from '../../ui';
import { paper, space, type } from '../../theme';
import type { RouteProps } from '../registry';
import { Check, Chips, Loading, Page, Says, Section, useLoad, type Said } from '../account/controls';
import { designToken, startDesign, withPictures, type Design, type DesignOptions, type Pictures, type PictureId, type Preview } from './model';
import { pickPicture, readDraft, res, saveDraft, sharePdf } from './native';

/** /design: the hanger designer as a form. The server draws each change with the website's own layout, so the picture here is what is printed. */
export function DesignScreen({ path }: RouteProps) {
  const o = useLoad(() => res.designOptions(), []), [draft, setDraft] = useState<Awaited<ReturnType<typeof readDraft>> | undefined>(undefined);
  useEffect(() => { readDraft().then(setDraft); }, []);
  if (!o.data || draft === undefined) return <Page>{o.error ? <><Note kind="bad">{o.error}</Note><Button title="Try again" onPress={o.load} /></> : <Loading />}</Page>;
  return <Designer o={o.data} draft={draft} token={designToken(path)} />;
}

function Designer({ o, draft, token }: { o: DesignOptions; draft: { design: Design; pics: Pictures } | null; token: string }) {
  const { c } = useTheme(), { width } = useWindowDimensions(), blank = o.templates[o.templates.length - 1]!;
  const [d, setD] = useState<Design>(draft?.design ?? startDesign(blank)), [pics, setPics] = useState<Pictures>(draft?.pics ?? {}), [side, setSide] = useState<'front' | 'back'>('front');
  const [view, setView] = useState<Preview | null>(null), [bad, setBad] = useState(''), [busy, setBusy] = useState(''), [said, setSaid] = useState<Said>(null), [done, setDone] = useState(false), seq = useRef(0);
  const set = <K extends keyof Design>(k: K) => (v: Design[K]) => { setDone(false); setD((x) => ({ ...x, [k]: v })); };
  // each pause in typing: draw it again on the server and keep the draft on the phone
  useEffect(() => {
    const n = ++seq.current, t = setTimeout(async () => {
      void saveDraft({ design: d, pics });
      const r = await res.preview(d, Object.fromEntries(Object.entries(pics).map(([k, p]) => [k, { w: p.w, h: p.h }])), token || undefined);
      if (n !== seq.current) return;
      if (r.ok) { setView(r.data); setBad(''); } else setBad(r.error);
    }, 600);
    return () => clearTimeout(t);
  }, [d, pics, token]);
  const svg = view ? view.sides[side === 'back' && view.sides[1] ? 1 : 0]! : '', xml = useMemo(() => (svg ? withPictures(svg, pics) : ''), [svg, pics]);
  const [, vw, vh] = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg) ?? ['', '288', '792'], w = Math.min(width - 2 * space.l, 240), h = Math.round((w * Number(vh)) / Number(vw));
  const files = () => Object.fromEntries(Object.entries(pics).map(([k, p]) => [k, p.data])), stop = view?.checks.some((x) => x.level === 'stop') ?? true;
  const text = (k: 'business' | 'headline' | 'offer' | 'code' | 'fine' | 'phone' | 'web' | 'address' | 'qrLabel' | 'backTitle' | 'backText', label: string, more: object = {}) => <Field label={label} value={d[k]} onChangeText={set(k)} maxLength={o.limits[k]} {...more} />;
  async function picture(id: PictureId) {
    setSaid(null);
    try { const p = await pickPicture(); if (p) { setDone(false); setPics((x) => ({ ...x, [id]: { w: p.w, h: p.h, data: p.data } })); } } catch (e) { setSaid({ kind: 'bad', text: e instanceof Error ? e.message : 'That picture could not be read.' }); }
  }
  async function pdf() {
    setBusy('pdf'); setSaid(null);
    const r = await res.pdf(d, files()), err = r.ok ? await sharePdf(r.data.name, r.data.pdf).catch(() => 'The file could not be saved on this phone.') : r.error;
    setBusy(''); if (err) setSaid({ kind: 'bad', text: err });
  }
  async function attach() {
    setBusy('attach'); setSaid(null);
    const r = await res.attach(token, d, files());
    setBusy(''); setSaid({ kind: r.ok ? 'ok' : 'bad', text: r.ok ? r.data.message : r.error }); if (r.ok) { success(); setDone(true); }
  }
  const swatches = [...new Map(o.templates.map((t) => [t.main, t])).values()];
  return (
    <Page>
      <H1>Design your hanger</H1>
      <P quiet>Free, and no account needed. Your design stays on this phone until you use it.</P>
      <View style={{ alignSelf: 'center', gap: space.s }}>
        <View style={{ width: w, height: h, backgroundColor: paper.white, borderWidth: 1, borderColor: c.line }} accessible accessibilityRole="image" accessibilityLabel={`${side === 'front' ? 'Front' : 'Back'} of your design`}>{xml ? <SvgXml xml={xml} width={w} height={h} /> : <Loading />}</View>
      </View>
      {bad ? <Note kind="bad">{bad}</Note> : null}
      {d.back ? <Chips label="Show" value={side} onChange={setSide} options={[{ id: 'front', label: 'Front' }, { id: 'back', label: 'Back' }]} /> : null}
      <Section title="Start from">
        <Chips label="Your industry" value={d.industry} onChange={(id) => { setDone(false); setD((x) => startDesign(o.templates.find((t) => t.id === id) ?? blank, x)); }} options={o.templates} />
        <Chips label="Piece" value={d.slot} onChange={set('slot')} options={o.slots} /><Chips label="Size" value={d.size} onChange={set('size')} options={o.sizes} />
        <Chips label="Layout" value={d.style} onChange={set('style')} options={o.styles} /><Chips label="Headline letters" value={d.face} onChange={set('face')} options={o.faces} />
        <Text style={{ color: c.text2, fontSize: type.small, fontWeight: '600' }}>Colours</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{swatches.map((t) => (
          <Pressable key={t.id} accessibilityRole="button" accessibilityLabel={`Colours of ${t.label}${d.main === t.main ? ', selected' : ''}`} onPress={() => { setDone(false); setD((x) => ({ ...x, main: t.main, accent: t.accent })); }}
            style={{ width: 44, height: 44, borderRadius: 22, overflow: 'hidden', borderWidth: d.main === t.main ? 3 : 1, borderColor: d.main === t.main ? c.text : c.line }}><View style={{ flex: 2, backgroundColor: t.main }} /><View style={{ flex: 1, backgroundColor: t.accent }} /></Pressable>))}</View>
      </Section>
      <Section title="Words">
        {text('business', 'Business name')}{text('headline', 'Headline')}{text('offer', 'Your offer')}
        <Field label="Points, one on each line" value={d.points.join('\n')} onChangeText={(v) => set('points')(v.split('\n').slice(0, o.limits.points ?? 5).map((x) => x.slice(0, o.limits.point ?? 60)))} multiline style={{ minHeight: 100, textAlignVertical: 'top' }} />
        {text('code', 'Offer code (optional)', { autoCapitalize: 'characters' })}{text('phone', 'Phone', { keyboardType: 'phone-pad' })}{text('web', 'Web address', { keyboardType: 'url', autoCapitalize: 'none', autoCorrect: false })}{text('address', 'Address (optional)')}{text('fine', 'Small print (optional)', { multiline: true })}
        {token ? <P quiet>The QR code on your piece is the counted code of your request, or your web address while ours is being set up.</P> : <Field label="QR code leads to (empty: your web address)" value={d.qr} onChangeText={set('qr')} keyboardType="url" autoCapitalize="none" autoCorrect={false} maxLength={o.limits.qr} />}
        {text('qrLabel', 'Words by the QR code')}
      </Section>
      <Section title="Pictures">
        {(['logo', 'photo'] as const).map((id) => <View key={id} style={{ gap: space.s }}><Button kind="quiet" title={`${pics[id] ? 'Change' : 'Add'} your ${id}`} onPress={() => picture(id)} />{pics[id] ? <Button kind="quiet" title={`Remove the ${id}`} onPress={() => setPics((x) => ({ ...x, [id]: undefined }))} /> : null}</View>)}
      </Section>
      <Section title="Back">
        <Check label="Print on the back too" value={d.back} onChange={(v) => { set('back')(v); setSide(v ? 'back' : 'front'); }} />
        {d.back ? <>{text('backTitle', 'Heading on the back')}{text('backText', 'Words on the back', { multiline: true, style: { minHeight: 88, textAlignVertical: 'top' } })}</> : null}
      </Section>
      <Section title="Ready to print?">
        {(view?.checks ?? []).map((x) => (x.level === 'ok' ? <P key={x.text} quiet>{x.text}</P> : <Note key={x.text} kind={x.level === 'stop' ? 'bad' : 'warn'}>{x.text}</Note>))}
        <Says said={said} />
        {done ? <Button title="Open my request" onPress={() => go(`/my-request/${token}`)} /> : token ? <Button title="Use this on my request" busy={busy === 'attach'} disabled={!!busy || stop} onPress={attach} /> : <Button title="Request a slot for it" onPress={() => go('/request')} />}
        <Button kind="quiet" title="Download the print file" busy={busy === 'pdf'} disabled={!!busy || stop} onPress={pdf} />
      </Section>
    </Page>
  );
}
