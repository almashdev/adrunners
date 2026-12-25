import { useEffect, useState } from 'react';
import { Image, Text, View } from 'react-native';
import { siteUrl } from '../../brand';
import { go } from '../../nav';
import { api } from '../../session';
import { BackInSight, Button, Card, Empty, Field, H1, H2, Note, P, Row, Small, success, useTheme } from '../../ui';
import { font, space, tint, type } from '../../theme';
import type { RouteProps } from '../registry';
import { Loading, Page, Says, useLoad, type Said } from '../account/controls';
import { first, personApi, type PersonPage } from './model';
import { visited } from './ref';

const person = personApi(api);

function Write({ p }: { p: PersonPage }) {
  const [f, setF] = useState({ name: '', email: '', phone: '', message: '' }), [busy, setBusy] = useState(false), [said, setSaid] = useState<Said>(null);
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  async function send() {
    const need = !f.name.trim() ? 'Add your name.' : !f.email.trim() && !f.phone.trim() ? 'Add an email address or a phone number.' : !f.message.trim() ? 'Write a message.' : '';
    if (need) return setSaid({ kind: 'bad', text: need });
    setBusy(true); setSaid(null);
    const r = await person.write(p.handle, f);
    setBusy(false); setSaid(r.ok ? { kind: 'ok', text: `Your message is on its way to ${first(p.name)}.` } : { kind: 'bad', text: r.error }); if (r.ok) success();
  }
  if (said?.kind === 'ok') return <BackInSight><Note kind="ok">{said.text}</Note></BackInSight>;
  return (
    <Card>
      <H2>{`Write to ${first(p.name)}`}</H2>
      <Field label="Your name" value={f.name} onChangeText={set('name')} autoComplete="name" maxLength={120} />
      <Field label="Email" value={f.email} onChangeText={set('email')} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" maxLength={254} />
      <Field label="Phone" value={f.phone} onChangeText={set('phone')} keyboardType="phone-pad" autoComplete="tel" maxLength={32} hint="An email address or a phone number is enough." />
      <Field label="Message" value={f.message} onChangeText={set('message')} multiline maxLength={2000} />
      <Small>We use this to answer you.</Small>
      <Says said={said} /><Button title="Send" busy={busy} onPress={send} />
      <Button kind="ghost" title="Privacy policy" onPress={() => go('/privacy')} />
    </Card>
  );
}

/** /p/[handle]: a sales person's page, from a link or from Contact. */
export function PersonScreen({ params }: RouteProps) {
  const { c } = useTheme(), handle = params.handle ?? '', m = useLoad(() => person.page(handle), [handle]), p = m.data;
  useEffect(() => { if (p) void visited(p.handle, p.ref_days); }, [p]);
  if (!p) return <Page>{m.error ? <><Empty title={m.missing ? 'That page was not found' : 'Something went wrong'} body={m.error} /><Button title={m.missing ? 'Contact us' : 'Try again'} onPress={() => (m.missing ? go('/contact') : m.load())} /></> : <Loading />}</Page>;
  return (
    <Page reload={m.load}>
      <View style={{ gap: space.m }}>
        {p.photo ? <Image source={{ uri: siteUrl(p.photo) }} style={{ width: 112, height: 112, borderRadius: 56 }} accessibilityLabel={p.name} />
          : <View style={{ width: 112, height: 112, borderRadius: 56, alignItems: 'center', justifyContent: 'center', backgroundColor: tint(c.ink, 0.12) }} accessible={false}><Text style={{ color: c.ink, fontFamily: font.heavy, fontSize: type.display }}>{p.name.slice(0, 1).toUpperCase()}</Text></View>}
        <H1>{p.name}</H1>{p.headline ? <P quiet>{p.headline}</P> : null}
      </View>
      {p.bio ? <View style={{ gap: space.s }}><H2>{`About ${first(p.name)}`}</H2><P>{p.bio}</P></View> : null}
      {p.items.length ? <Card><H2>{p.items_title}</H2>{p.items.map((i, n) => <Row key={i.id} icon={i.id.startsWith('run:') ? 'calendar-days' : 'map-pin'} title={i.title} detail={i.note ?? undefined} last={n === p.items.length - 1} onPress={() => go(i.href)} />)}</Card> : null}
      <Write p={p} />
      {p.badge ? <P quiet center>Powered by AdRunners</P> : null}
    </Page>
  );
}
