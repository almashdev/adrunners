import { useCallback, useEffect, useState } from 'react';
import { Share, View } from 'react-native';
import { Button, Card, Empty, Field, H1, Header, Note, P, Queues, Screen, success } from '../../ui';
import { space } from '../../theme';
import type { RouteProps } from '../registry';
import type { DistributorPage, ReferralPage } from './api';
import { Documents } from './Documents';
import { Monthly } from './Monthly';
import { bankErrors, type BankForm } from './logic';
import { forgetPage } from './route-native';
import { Heading, Lines, Pair, PullPage, useLoad, type PageRow } from './Shared';
import { getSecret, partnerApi, setSecret, type PartnerKind } from './session';

// Referral partner page and distributor statement, native. Opened by the emailed link (/my-partner/[token], /my-statement/[token])
// or from the partner portal; a page that loads is kept on the phone (Keychain or Keystore) so the portal is there next time.
const BAD = 'This link has expired. Ask us for a new link.';

export function useToken(kind: PartnerKind, fromLink?: string) {
  const [token, setToken] = useState<string | null | undefined>(fromLink);
  useEffect(() => { if (!fromLink) getSecret(kind).then(setToken); }, [kind, fromLink]);
  return token;
}
export const keep = (kind: PartnerKind, token: string, fromLink?: string) => { if (fromLink) getSecret(kind).then((cur) => { if (cur !== token) setSecret(kind, token); }); };

/** Take the link off this phone, and a distributor's saved routes page with it. */
const forget = async (kind: PartnerKind) => { if (kind === 'distributor') await forgetPage(); await setSecret(kind, null); };

export function Expired({ kind }: { kind: PartnerKind }) {
  return <Screen><Empty title="This page is not available" body={BAD} /><Button kind="quiet" title="Remove it from this phone" onPress={() => forget(kind)} /></Screen>;
}

export function ReferralBody({ token, fromLink }: { token: string; fromLink?: string }) {
  const fn = useCallback(() => partnerApi.referral(token), [token]);
  const { data, err, reload } = useLoad(fn);
  useEffect(() => { if (data) keep('referral', token, fromLink); }, [data, token, fromLink]);
  if (err?.code === 'not_found') return <Expired kind="referral" />;
  const d: ReferralPage | null = data;
  const rows: PageRow[] = d ? [
    { key: 'share', node: (
      <Card><Heading>{d.shareHeading}</Heading><P>{d.shareText}</P>
        {d.link ? <Button icon="share-2" title="Share my link" onPress={() => { Share.share({ message: d.link! }).catch(() => undefined); }} /> : null}</Card>) },
    { key: 'refs', node: (
      <Card><Heading>{d.referralsHeading}</Heading>
        {d.rows.length === 0 ? <P quiet>{d.noReferrals}</P> : d.rows.map((r, i) => (
          <View key={i} style={{ gap: 2, paddingVertical: space.xs }}><Pair label={d.head[0]!} value={r.who} /><Pair label={d.head[1]!} value={r.month} /><Pair label={d.head[2]!} value={r.state} /><Pair label={d.head[3]!} value={r.fee} /></View>))}
      </Card>) },
    ...(d.payouts.length ? [{ key: 'paid', node: <Card><Heading>{d.paidHeading}</Heading><Lines lines={d.payouts} /></Card> }] : [])
  ] : [];
  return <PullPage header={d ? <><Header eyebrow={d.tag} title={d.title} lead={d.lead} /><Queues tiles={d.tiles} /></> : null} rows={rows} loading={!data} err={err ? err.text : null} onRefresh={reload} onTryAgain={reload} />;
}

/** /my-partner/[token] */
export function ReferralPartner({ params }: RouteProps) { return <ReferralBody token={params.token ?? ''} fromLink={params.token ?? ''} />; }
/** The referral portal's page tab, from the token kept on the phone. */
export function ReferralHome() { const t = useToken('referral'); return t ? <ReferralBody token={t} /> : <Screen><Empty title="No page yet" body="Open the link in your email to add your page." /></Screen>; }

function BankForm_({ token, saved, onSaved }: { token: string; saved: string; onSaved: () => void }) {
  const [f, setF] = useState<BankForm>({ holder: '', institution_no: '', transit_no: '', account_no: '' });
  const [touched, setTouched] = useState(false); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ kind: 'ok' | 'bad'; text: string } | null>(null);
  const errs = touched ? bankErrors(f) : {};
  const set = (k: keyof BankForm) => (v: string) => setF((p) => ({ ...p, [k]: v }));
  async function save() {
    setTouched(true);
    if (Object.keys(bankErrors(f)).length) return;
    setBusy(true); setMsg(null);
    const r = await partnerApi.saveBank(token, f);
    setBusy(false);
    if (!r.ok) { setMsg({ kind: 'bad', text: r.error }); return; }
    success(); setMsg({ kind: 'ok', text: saved }); setF({ holder: '', institution_no: '', transit_no: '', account_no: '' }); setTouched(false); onSaved();
  }
  return (
    <View style={{ gap: space.m }}>
      <Field label="Name on the account" value={f.holder} onChangeText={set('holder')} maxLength={120} autoComplete="name" error={errs.holder} />
      <Field label="Institution number" value={f.institution_no} onChangeText={set('institution_no')} maxLength={3} inputMode="numeric" keyboardType="number-pad" error={errs.institution_no} />
      <Field label="Transit number" value={f.transit_no} onChangeText={set('transit_no')} maxLength={5} inputMode="numeric" keyboardType="number-pad" error={errs.transit_no} />
      <Field label="Account number" value={f.account_no} onChangeText={set('account_no')} maxLength={15} inputMode="numeric" keyboardType="number-pad" autoComplete="off" error={errs.account_no} />
      {msg ? <Note kind={msg.kind}>{msg.text}</Note> : null}
      <Button title="Save the bank account" onPress={save} busy={busy} />
    </View>
  );
}

/** The statement (`part` statement), the bank form (`bank`), the documents (`documents`) or everything (`all`, the website's one page). */
export function DistributorBody({ token, fromLink, part = 'all' }: { token: string; fromLink?: string; part?: 'all' | 'statement' | 'bank' | 'documents' }) {
  const fn = useCallback(() => partnerApi.distributor(token), [token]);
  const { data, err, reload } = useLoad(fn);
  useEffect(() => { if (data) keep('distributor', token, fromLink); }, [data, token, fromLink]);
  if (err?.code === 'not_found') return <Expired kind="distributor" />;
  const d: DistributorPage | null = data;
  const statement: PageRow[] = d ? [
    { key: 'drops', node: (
      <Card><Heading>{d.dropsHeading}</Heading>
        {d.drops.length === 0 ? <P quiet>{d.noDrops}</P> : d.drops.map((r, i) => (
          <View key={i} style={{ gap: 2, paddingVertical: space.xs }}>
            <Pair label={d.head[0]!} value={r.date} /><Pair label={d.head[1]!} value={r.area} /><Pair label={d.head[2]!} value={r.doors} /><Pair label={d.head[3]!} value={r.rate} /><Pair label={d.head[4]!} value={r.amount} /><Pair label={d.head[5]!} value={r.state} />
          </View>))}
      </Card>) },
    ...(d.tips?.length ? [{ key: 'tips', node: <Card><Heading>{d.tipsHeading ?? 'Tips'}</Heading><P quiet>{d.tipsIntro ?? ''}</P><Lines lines={d.tips} /></Card> }] : []),
    ...(d.payouts.length ? [{ key: 'paid', node: <Card><Heading>{d.paidHeading}</Heading><Lines lines={d.payouts} /></Card> }] : []),
    ...(d.monthly?.months.length ? [{ key: 'monthly', node: <Monthly token={token} d={d.monthly} /> }] : []),
    { key: 'mm', node: <P quiet>{d.mismatch}</P> }
  ] : [];
  const bank: PageRow[] = d ? [
    { key: 'bank', node: (
      <Card><Heading>{d.bankHeading}</Heading><P quiet>{d.bankIntro}</P>
        {d.bankOnFile ? <P>{d.bankOnFile}</P> : null}
        {d.bankAsk ? <P>{d.bankAsk}</P> : <><BankForm_ token={token} saved={d.bankSaved} onSaved={reload} /><P quiet>{d.bankHelp}</P></>}
      </Card>) }
  ] : [];
  const rows: PageRow[] = d ? [
    ...(part === 'all' || part === 'statement' ? statement : []),
    ...((part === 'all' || part === 'documents') && d.documents ? [{ key: 'documents', node: <Documents token={token} d={d.documents} reload={reload} /> }] : []),
    ...(part === 'all' || part === 'bank' ? bank : [])
  ] : [];
  return <PullPage header={d ? <>{part === 'documents' || part === 'bank' ? <H1>{part === 'bank' ? 'Bank account' : 'Documents'}</H1> : <Header eyebrow={d.tag} title={d.title} lead={d.lead} />}{part === 'all' || part === 'statement' ? <Queues tiles={d.tiles} /> : null}</> : null} rows={rows} loading={!data} err={err ? err.text : null} onRefresh={reload} onTryAgain={reload} />;
}

/** /my-statement/[token] */
export function DistributorStatement({ params }: RouteProps) { return <DistributorBody token={params.token ?? ''} fromLink={params.token ?? ''} />; }
export function DistributorHome({ part }: { part: 'all' | 'statement' | 'bank' | 'documents' }) {
  const t = useToken('distributor');
  return t ? <DistributorBody token={t} part={part} /> : <Screen><Empty title="No statement yet" body="Open the link in your email to add your statement." /></Screen>;
}

/** /my-statement, where a phone alert about a document leads: the page of the link kept on this phone. */
export function DistributorStatementHome() { return <DistributorHome part="all" />; }

/** The partner portals' last tab: take this page off the phone. */
export function PartnerAccount({ kind }: { kind: PartnerKind }) {
  return (
    <Screen narrow>
      <H1>Account</H1>
      <Card>
        <P>Your page is kept on this phone only. Removing it does not change anything on our side; open the link in your email to add it again.</P>
        <Button kind="quiet" title="Remove my page from this phone" onPress={() => forget(kind)} />
      </Card>
    </Screen>
  );
}
