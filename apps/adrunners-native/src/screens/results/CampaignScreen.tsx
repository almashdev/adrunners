import { useEffect, useState } from 'react';
import { Image, Linking, Text, View } from 'react-native';
import { siteUrl } from '../../brand';
import { go } from '../../nav';
import { Button, Empty, Field, H2, Note, P, Pressy, success, useTheme } from '../../ui';
import { HIT, paper, radius, space, type } from '../../theme';
import type { RouteProps } from '../registry';
import { Check, KV, Loading, Page, Says, useLoad, type Said } from '../account/controls';
import { onColour, type PublicPage } from './model';
import { res } from './native';

function Write({ p }: { p: PublicPage }) {
  const [f, setF] = useState({ name: '', email: '', phone: '', message: '' }), [ok, setOk] = useState(false), [busy, setBusy] = useState(false), [said, setSaid] = useState<Said>(null);
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  async function send() {
    const need = !f.name.trim() ? 'Add your name.' : !f.email.trim() && !f.phone.trim() ? 'Add an email address or a phone number, so they can answer.' : !ok ? 'Tick the box so they may answer you.' : '';
    if (need) return setSaid({ kind: 'bad', text: need });
    setBusy(true); setSaid(null);
    const r = await res.enquire(p.slug, { ...f, consent: ok });
    setBusy(false); setSaid(r.ok ? { kind: 'ok', text: r.data.message } : { kind: 'bad', text: r.error }); if (r.ok) success();
  }
  if (said?.kind === 'ok') return <Note kind="ok">{said.text}</Note>;
  return (
    <View style={{ gap: space.m }}>
      <H2>Send a message</H2>
      <Field label="Your name" value={f.name} onChangeText={set('name')} autoComplete="name" maxLength={120} />
      <Field label="Email" value={f.email} onChangeText={set('email')} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" maxLength={254} />
      <Field label="Phone" value={f.phone} onChangeText={set('phone')} keyboardType="phone-pad" autoComplete="tel" maxLength={32} />
      <Field label="Message (optional)" value={f.message} onChangeText={set('message')} multiline maxLength={2000} style={{ minHeight: 88, textAlignVertical: 'top' }} />
      <Check label={p.consent ?? `${p.business} may answer this message.`} value={ok} onChange={setOk} />
      <Button kind="quiet" title="Privacy policy" onPress={() => go('/privacy')} />
      <Says said={said} /><Button title="Send message" busy={busy} onPress={send} />
    </View>
  );
}

/** /c/[slug]: an advertiser's campaign page, opened from a QR code or from the editor. */
export function CampaignScreen({ params }: RouteProps) {
  const { c } = useTheme(), slug = params.slug ?? '', m = useLoad(() => res.page(slug), [slug]), p = m.data, live = !!p && !p.ended;
  useEffect(() => { if (live) void res.tap(slug, 'view'); }, [live, slug]);
  if (!p) return <Page>{m.error ? <><Empty title={m.missing ? 'That page was not found' : 'Something went wrong'} body={m.error} /><Button title={m.missing ? 'Contact us' : 'Try again'} onPress={() => (m.missing ? go('/contact') : m.load())} /></> : <Loading />}</Page>;
  const on = onColour(p.colour), open = (k: 'call' | 'directions', url: string) => { void res.tap(slug, k); Linking.openURL(url).catch(() => undefined); };
  const call = () => open('call', `tel:${p.phone!.replace(/[^0-9+]/g, '')}`);
  if (p.ended) return <Page><Empty title="This offer has ended" body={`Get in touch with ${p.business} to ask what is on now.`} />{p.phone ? <Button title="Call" onPress={() => { Linking.openURL(`tel:${p.phone!.replace(/[^0-9+]/g, '')}`).catch(() => undefined); }} /> : null}</Page>;
  return (
    <Page reload={m.load} busy={m.busy}>
      <View style={{ backgroundColor: p.colour, borderRadius: radius.outer, padding: space.xl, gap: space.m }}>
        {p.logo ? <Image source={{ uri: siteUrl(`/c/${p.slug}/${p.logo}`) }} style={{ height: 64, width: '60%', backgroundColor: paper.white, borderRadius: 12 }} resizeMode="contain" accessibilityLabel={`${p.business} logo`} /> : null}
        <Text style={{ color: on, fontSize: type.body, fontWeight: '600' }}>{p.business}</Text>
        <Text accessibilityRole="header" style={{ color: on, fontSize: type.h1, lineHeight: 34, fontWeight: '700' }}>{p.headline}</Text>
      </View>
      {p.photo ? <Image source={{ uri: siteUrl(`/c/${p.slug}/${p.photo}`) }} style={{ width: '100%', height: 220, borderRadius: radius.outer }} resizeMode="cover" accessible={false} /> : null}
      <Text style={{ color: c.text, fontSize: 20, lineHeight: 27, fontWeight: '600' }}>{p.offer}</Text>
      {p.offer_code ? <KV k="Say this code" v={p.offer_code} strong /> : null}
      {p.phone ? <Pressy label={`Call ${p.business}`} onPress={call}><View style={{ minHeight: HIT + 8, borderRadius: radius.inner, backgroundColor: p.colour, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: on, fontSize: type.body, fontWeight: '700' }}>Call</Text></View></Pressy> : null}
      {p.address ? <Button kind="quiet" title="Directions" onPress={() => open('directions', `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.address!)}`)} /> : null}
      {p.points.map((x) => <P key={x}>{`• ${x}`}</P>)}
      <View><KV k="Opening hours" v={p.hours} /><KV k="Find us" v={p.address} /><KV k="Phone" v={p.phone} /></View>
      <Write p={p} />
    </Page>
  );
}
