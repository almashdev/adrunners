import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { BRAND } from '../../brand';
import { go, goBack } from '../../nav';
import { Badge, Button, Card, Field, Group, H1, Header, Note, P, Pressy, Row, Screen, success, useTheme } from '../../ui';
import { space, type } from '../../theme';
import type { RouteProps } from '../registry';
import type { DocSection, FeedRow } from './api';
import { openInvestorDocument } from './files';
import { limitSections, readPasted, SIGN_IN } from './logic';
import { Heading, Lines, PullPage, useLoad, type PageRow } from './Shared';
import { endToken } from '../../session';
import { getSecret, partnerApi, setSecret } from './session';
import { useEffect } from 'react';

// The investor portal, native: sign-in with a one-time emailed link, dashboard, documents, updates. Words and rules are the
// website's (src/server/mobile/partner.ts calls the same kit functions); a PDF opens in the phone's own viewer.

function useInvestorToken() {
  const [token, setToken] = useState<string | null | undefined>(undefined);
  useEffect(() => { getSecret('investor').then(setToken); }, []);
  return token;
}
/** The session ended: forget it and show sign-in. */
const endSession = () => setSecret('investor', null);

export function SignInForm({ note }: { note?: 'sent' | 'out' | 'link' | null }) {
  const [email, setEmail] = useState(''); const [pasted, setPasted] = useState('');
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ kind: 'ok' | 'bad'; text: string } | null>(null);
  const [partnerPaste, setPartnerPaste] = useState('');
  const shown = msg ?? (note === 'link' ? { kind: 'bad' as const, text: SIGN_IN.linkBad } : note === 'out' ? { kind: 'ok' as const, text: SIGN_IN.out } : null);
  async function send() {
    if (!/^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$/.test(email.trim())) { setMsg({ kind: 'bad', text: SIGN_IN.emailBad }); return; }
    setBusy(true); setMsg(null);
    const r = await partnerApi.investorLink(email.trim());
    setBusy(false);
    setMsg(r.ok ? { kind: 'ok', text: SIGN_IN.sent } : { kind: 'bad', text: r.error });
  }
  async function acceptLink(text: string) {
    const p = readPasted(text);
    if (!p) { setMsg({ kind: 'bad', text: 'That is not one of our links. Copy the whole link from the email.' }); return; }
    setBusy(true); setMsg(null);
    if (p.kind === 'investor') {
      const r = await partnerApi.investorSession(p.link);
      setBusy(false);
      if (!r.ok) { setMsg({ kind: 'bad', text: r.error }); return; }
      success(); await setSecret('investor', r.data.token);
    } else {
      const w = await partnerApi.who(p.token);
      setBusy(false);
      if (!w.ok) { setMsg({ kind: 'bad', text: w.error }); return; }
      success(); await setSecret(w.data.kind, p.token);
    }
  }
  return (
    <Screen narrow>
      <H1>{SIGN_IN.title(BRAND.name)}</H1>
      {shown ? <Note kind={shown.kind}>{shown.text}</Note> : null}
      <Card>
        <Field label={SIGN_IN.email} value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" textContentType="emailAddress" autoCapitalize="none" inputMode="email" maxLength={254} enterKeyHint="go" onSubmitEditing={send} />
        <Button title={SIGN_IN.send} onPress={send} busy={busy} />
        <P quiet>{SIGN_IN.note}</P>
      </Card>
      <Card>
        <P>Have the link from the email on this phone?</P>
        <Field label="Paste the sign-in link" value={pasted} onChangeText={setPasted} autoCapitalize="none" autoCorrect={false} maxLength={600} />
        <Button kind="quiet" title="Sign in with the link" onPress={() => acceptLink(pasted)} disabled={!pasted.trim()} />
      </Card>
      <Card>
        <P>Referral partner, distributor or printer? Paste the link from your email to keep your page in the app.</P>
        <Field label="Paste your page link" value={partnerPaste} onChangeText={setPartnerPaste} autoCapitalize="none" autoCorrect={false} maxLength={600} />
        <Button kind="quiet" title="Open my page" onPress={() => acceptLink(partnerPaste)} disabled={!partnerPaste.trim()} />
      </Card>
    </Screen>
  );
}

/** /investor/sign-in */
export function InvestorSignIn(_p: RouteProps) {
  const token = useInvestorToken();
  if (token) return <InvestorHome path="/investor" params={{}} />;
  return <SignInForm />;
}

/** /investor/in/[token]: the emailed link, opened in the app. */
export function InvestorLink({ params }: RouteProps) {
  const [state, setState] = useState<'busy' | 'done' | 'bad'>('busy');
  useEffect(() => {
    (async () => {
      const r = await partnerApi.investorSession(params.token ?? '');
      if (r.ok) { await setSecret('investor', r.data.token); success(); setState('done'); } else setState('bad');
    })();
  }, [params.token]);
  if (state === 'bad') return <SignInForm note="link" />;
  return (
    <Screen narrow>
      <H1>{SIGN_IN.title(BRAND.name)}</H1>
      {state === 'busy' ? <P quiet>Signing you in</P> : <><Note kind="ok">You are signed in.</Note><Button title="Open my portal" onPress={goBack} /></>}
    </Screen>
  );
}

function DocRow({ d, onOpen, busy }: { d: DocSection['items'][number]; onOpen: () => void; busy: boolean }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.s }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: c.text, fontSize: type.body, fontWeight: '600' }}>{d.title}</Text>
        <Text style={{ color: c.text2, fontSize: type.small }}>{d.detail}</Text>
      </View>
      <View style={{ minWidth: 120 }}><Button kind="quiet" title={d.file === 'link' ? 'Open deck' : 'Open PDF'} onPress={onOpen} busy={busy} /></View>
    </View>
  );
}

function useDocOpener() {
  const [busy, setBusy] = useState<string | null>(null); const [err, setErr] = useState<string | null>(null);
  const open = useCallback(async (id: string) => { setBusy(id); setErr(null); const e = await openInvestorDocument(id); setBusy(null); setErr(e); }, []);
  return { busy, err, open };
}

function sectionRows(sections: DocSection[], o: ReturnType<typeof useDocOpener>, empty: string): PageRow[] {
  if (!sections.length) return [{ key: 'empty', wide: true, node: <P quiet>{empty}</P> }];
  return sections.map((s) => ({ key: `s-${s.key}`, node: (
    <Card><Heading>{s.label}</Heading>{s.items.map((d) => <DocRow key={d.id} d={d} busy={o.busy === d.id} onOpen={() => o.open(d.id)} />)}</Card>) }));
}
function feedRows(heading: string, lead: string | null, feed: FeedRow[], empty: string, key = 'feed'): PageRow[] {
  return [{ key, wide: true, node: (
    <Card><Heading>{heading}</Heading>
      {lead ? <P quiet>{lead}</P> : null}
      {feed.length ? feed.map((f) => <View key={f.id} style={{ gap: space.xs, paddingVertical: space.xs }}><P>{f.title}</P><P quiet>{f.when}</P><Lines lines={f.points} /></View>) : <P quiet>{empty}</P>}
    </Card>) }];
}
const FEED_EMPTY = 'The first release notes appear here as they are written.';

/** /investor */
export function InvestorHome(_p: RouteProps) {
  const token = useInvestorToken();
  const fn = useCallback(() => partnerApi.investorHome(), []);
  const { data, err, reload } = useLoad(fn, endSession);
  const o = useDocOpener();
  if (token === null || (err && err.code === 'auth')) return <SignInForm />;
  const rows: PageRow[] = data ? [
    ...(o.err ? [{ key: 'oe', node: <Note kind="bad">{o.err}</Note> }] : []),
    ...sectionRows(limitSections(data.sections, data.latestLimit), o, 'The documents are being prepared. Each one is emailed to you as it is added.'),
    { key: 'all', wide: true, node: <Button kind="quiet" title="Every document" onPress={() => go('/investor/documents')} /> },
    ...feedRows(data.feedHeading, null, data.feed, FEED_EMPTY),
    { key: 'every', wide: true, node: <Button kind="quiet" title="Every update" onPress={() => go('/investor/updates')} /> }
  ] : [];
  return <PullPage header={data ? <Header title={data.title} lead={'lead' in data ? String(data.lead) : undefined} /> : null} rows={rows} loading={!data} err={err && err.code !== 'auth' ? err.text : null} onRefresh={reload} onTryAgain={reload} />;
}

/** /investor/documents */
export function InvestorDocuments(_p: RouteProps) {
  const token = useInvestorToken();
  const fn = useCallback(() => partnerApi.investorDocuments(), []);
  const { data, err, reload } = useLoad(fn, endSession);
  const o = useDocOpener();
  const [q, setQ] = useState('');
  if (token === null || (err && err.code === 'auth')) return <SignInForm />;
  const needle = q.trim().toLowerCase();
  const sections = data ? data.sections.map((s) => ({ ...s, items: s.items.filter((i) => !needle || i.title.toLowerCase().includes(needle)) })).filter((s) => s.items.length) : [];
  const rows: PageRow[] = data ? [
    ...(o.err ? [{ key: 'oe', node: <Note kind="bad">{o.err}</Note> }] : []),
    ...sectionRows(sections, o, data.empty)
  ] : [];
  return <PullPage header={data ? <Header title={data.title} lead={'lead' in data ? String(data.lead) : undefined} /> : null} rows={rows} loading={!data} err={err && err.code !== 'auth' ? err.text : null} onRefresh={reload} onTryAgain={reload} hasSearch search={q} onSearch={setQ} />;
}

/** /investor/updates */
export function InvestorUpdates(_p: RouteProps) {
  const token = useInvestorToken();
  const fn = useCallback(() => partnerApi.investorUpdates(), []);
  const { data, err, reload } = useLoad(fn, endSession);
  const o = useDocOpener();
  if (token === null || (err && err.code === 'auth')) return <SignInForm />;
  const rows: PageRow[] = data ? [
    ...(o.err ? [{ key: 'oe', node: <Note kind="bad">{o.err}</Note> }] : []),
    ...(data.notices.length ? [{ key: 'n', node: (
      <Card><Heading>{data.noticesHeading}</Heading>
        {data.notices.map((n) => (
          <Pressy key={`${n.item}-${n.title}`} onPress={() => o.open(n.item)} label={`Open ${n.title}`}>
            <View style={{ gap: space.xs, paddingVertical: space.s }}>{n.read ? null : <Badge>New</Badge>}<P>{n.title}</P><P quiet>{n.when}</P></View>
          </Pressy>))}
      </Card>) }] : []),
    ...feedRows(data.feedHeading, data.feedLead, data.feed, data.empty)
  ] : [];
  return <PullPage header={data ? <Header title={data.title} lead={'lead' in data ? String(data.lead) : undefined} /> : null} rows={rows} loading={!data} err={err && err.code !== 'auth' ? err.text : null} onRefresh={reload} onTryAgain={reload} />;
}

/** The investor's account tab: who is signed in and sign out. */
export function InvestorAccount() {
  const [busy, setBusy] = useState(false);
  return (
    <Screen narrow>
      <Header title="Account" lead={`You are signed in to the ${BRAND.name} investor portal on this phone.`} />
      <Group>
        <Row icon="file-text" title="Documents" onPress={() => go('/investor/documents')} />
        <Row icon="newspaper" title="Updates" onPress={() => go('/investor/updates')} last />
      </Group>
      <Button kind="quiet" icon="log-out" title="Sign out" busy={busy} onPress={async () => { setBusy(true); await endToken('investor', await getSecret('investor'), () => setSecret('investor', null)); setBusy(false); }} />
    </Screen>
  );
}
