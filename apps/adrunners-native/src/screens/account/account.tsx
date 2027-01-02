import { AccountSearch } from './AccountSearch';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { authChanged, go, goBack, goStart } from '../../nav';
import { dropFiles } from '../../uploads';
import { api, setToken, signOut as endMember } from '../../session';
import { turnOffAlerts } from '../../push';
import { money, longDate } from '../../api';
import { monthDay } from '../../dates';
import { Badge, Button, Columns, Failed, Field, H1, H2, Note, P, success, useTheme, Row } from '../../ui';
import { space, type } from '../../theme';
import type { RouteProps } from '../registry';
import { PostalField } from '../../AddressFields';
import { Details } from '../Details';
import { Choices, type ChoiceSource } from '../Choices';
import { acct, Chips, KV, Loading, Page, Says, Section, useLoad, type Said } from './controls';
import { ArtworkUpload, FileButton, ProofAnswer, StillToPay } from './parts';
import { ARTWORK_WORDS, fileSize, queryOf, statusWords } from './util';
import type { AccountBooking } from './api';

const dayOf = (iso: string) => monthDay(iso);

function BookingCard({ b, owes, maxMb, reload }: { b: AccountBooking; owes: boolean; maxMb: number; reload: () => void }) {
  const { c } = useTheme();
  const total = b.quote_cents ? b.quote_cents + (b.tax_cents ?? 0) : 0;
  return (
    <Section>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: space.s }}>
        <Text style={{ color: c.text, fontSize: type.h3, fontWeight: '700' }}>Request {b.number}</Text>
        <Badge kind={b.status === 'delivered' ? 'ok' : b.status === 'cancelled' ? 'quiet' : b.status === 'quoted' ? 'warn' : 'accent'}>{statusWords(b)}</Badge>
      </View>
      <View>
      <KV k="Area" v={b.area ?? 'To be confirmed'} /><KV k="Run date" v={b.run_date ? longDate(b.run_date) : 'To be confirmed'} /><KV k="Slot" v={b.slot_type} />
      <KV k={b.own_prints ? 'Pieces' : 'Artwork'} v={b.own_prints ? 'You bring them, printed' : ARTWORK_WORDS[b.artwork_status] ?? b.artwork_status} />
      {b.quote_cents ? <KV k={owes ? 'Total, with HST' : b.paid_at ? 'Paid' : 'Quote, with HST'} v={money(total)} /> : null}
      {(owes || !b.paid_at) && b.quote_cents && b.balance_cents > 0 && b.balance_cents < total ? <KV k="Left to pay" v={money(b.balance_cents)} /> : null}
      <KV k="Campaign" v={b.campaign} />
      </View>
      {b.status === 'quoted' && !b.paid_at ? <Button title={`Pay and book ${b.number}`} onPress={() => go(`/my-request/${b.token}`)} /> : null}
      {b.files.map((f) => <FileButton key={f.id} title={`${f.label || 'Artwork file'} (${fileSize(f.bytes)})`} path={`/artwork/${f.id}/file`} filename={`${b.number}-${f.label || 'artwork'}`} />)}
      {b.proof_status === 'sent' ? <View style={{ gap: space.s }}><P>Your proof is ready. Open it above, check it, then answer.</P><ProofAnswer token={b.token} onDone={reload} /></View> : null}
      {!b.own_prints && !['printed', 'delivered', 'cancelled'].includes(b.status) && b.artwork_status !== 'approved' ? <ArtworkUpload bookingId={b.id} maxMb={maxMb} onDone={reload} /> : null}
      <Button kind="quiet" title={`Open request ${b.number}`} onPress={() => go(`/my-request/${b.token}`)} />
      {b.quote_cents ? <FileButton title={b.paid_at ? 'Receipt (PDF)' : 'Invoice (PDF)'} path={`/receipt/${b.number}/file`} filename={`${b.number}.pdf`} /> : null}
    </Section>
  );
}

function ProfileForm({ name, business, phone, reload }: { name: string; business: string; phone: string; reload: () => void }) {
  const [f, setF] = useState({ name, business_name: business, phone }); const [busy, setBusy] = useState(false); const [said, setSaid] = useState<Said>(null);
  return (
    <View style={{ gap: space.m }}>
      <Field label="Your name" value={f.name} onChangeText={(v) => setF({ ...f, name: v })} autoComplete="name" maxLength={120} />
      <Field label="Business name" value={f.business_name} onChangeText={(v) => setF({ ...f, business_name: v })} autoComplete="organization-title" maxLength={160} />
      <Field label="Phone" value={f.phone} onChangeText={(v) => setF({ ...f, phone: v })} keyboardType="phone-pad" autoComplete="tel" maxLength={32} />
      <Says said={said} />
      <Button title="Save my details" busy={busy} onPress={async () => { setBusy(true); const r = await acct.saveProfile(f); setBusy(false); setSaid(r.ok ? { kind: 'ok', text: r.data.message } : { kind: 'bad', text: r.error }); if (r.ok) { success(); reload(); } }} />
    </View>
  );
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** Rewards (the birthday credit), the business postal code and the birthday: the website's "Rewards" and "Business address" sections. */
function Extras() {
  const r = useLoad(() => api.rewards() as never as Promise<{ ok: true; data: { on: boolean; birthday_cents: number; credits: Array<{ code: string; label: string; cents: number; ends_at: string | null; used: boolean }>; birthday: { month: number; day: number } | null; postal_code: string | null } } | { ok: false; error: string; code: string }>, []);
  const d = r.data;
  const [vals, setVals] = useState<{ postal?: string; month?: string; day?: string }>({}); const [said, setSaid] = useState<Said>(null); const [busy, setBusy] = useState(false);
  if (!d) return null;
  const month = vals.month ?? (d.birthday ? String(d.birthday.month) : ''), dayNo = vals.day ?? (d.birthday ? String(d.birthday.day) : ''), postal = vals.postal ?? d.postal_code ?? '';
  return (
    <>
      {d.on ? (
        <Section title="Rewards">
          {d.credits.filter((x) => !x.used && (!x.ends_at || new Date(x.ends_at) > new Date())).map((x) => (
            <View key={x.code} style={{ gap: space.s }}><P>{money(x.cents)} {x.label.toLowerCase()}. Code {x.code}{x.ends_at ? `, use it by ${dayOf(x.ends_at)}` : ''}</P><Button title="Use my credit" onPress={() => go(`/request?promo=${encodeURIComponent(x.code)}`)} /></View>))}
          <P quiet>{d.birthday ? `Your birthday is on file (${MONTHS[d.birthday.month - 1]} ${d.birthday.day}). We send you a ${money(d.birthday_cents)} credit each year.` : `Tell us your birthday (month and day only) and we send you a ${money(d.birthday_cents)} credit each year.`}</P>
          <Chips label="Month" value={month} onChange={(v) => setVals({ ...vals, month: v })} options={MONTHS.map((m, i) => ({ id: String(i + 1), label: m.slice(0, 3) }))} />
          <Field label="Day" value={dayNo} onChangeText={(v) => setVals({ ...vals, day: v.replace(/\D/g, '').slice(0, 2) })} keyboardType="number-pad" maxLength={2} />
        </Section>) : null}
      <Section title="Business address">
        <PostalField label="Business postal code" value={postal} onChange={(v) => setVals((o) => ({ ...o, postal: v }))} />
        <Says said={said} />
        <Button title="Save" busy={busy} onPress={async () => { setBusy(true); const res = await acct.saveExtras({ postal_code: postal, birth_month: month, birth_day: dayNo }); setBusy(false); setSaid(res.ok ? { kind: 'ok', text: res.data.message } : { kind: 'bad', text: res.error }); if (res.ok) { success(); r.load(); } }} />
      </Section>
    </>
  );
}

function Delete({ onGone, start }: { onGone: () => void; start: boolean }) {
  const [open, setOpen] = useState(start); const [confirm, setConfirm] = useState(''); const [busy, setBusy] = useState(false); const [said, setSaid] = useState<Said>(null);
  return (
    <Section title="Delete my account">
      {!open ? <Button kind="quiet" title="Delete my account" onPress={() => setOpen(true)} /> : (
        <View style={{ gap: space.m }}>
          <P>This erases your name, email address, phone number and saved card, cancels your open requests and signs you out. Past payments stay on record without your name, as tax law asks.</P>
          <Field label="Type DELETE to confirm" value={confirm} onChangeText={setConfirm} autoCapitalize="characters" autoCorrect={false} maxLength={20} />
          <Says said={said} />
          <Button kind="danger" title="Delete my account" busy={busy} onPress={async () => { setBusy(true); const r = await acct.deleteAccount(confirm); setBusy(false); if (r.ok) onGone(); else setSaid({ kind: 'bad', text: r.error }); }} />
        </View>)}
    </Section>
  );
}

/** The advertiser's account, native: every part of the website's /account page. */
export function AccountScreen({ path }: RouteProps) {
  const q = queryOf(path);
  const a = useLoad(() => acct.account(), []);
  const [sub, setSub] = useState<'main' | 'details'>('main');
  const [said, setSaid] = useState<Said>(null);
  const d = a.data;
  if (sub === 'details') return <Details back={() => setSub('main')} />;
  async function signOut() { await dropFiles('member'); await turnOffAlerts().catch(() => {}); await endMember(); authChanged(); goStart(); go('/sign-in?out=1'); }
  const gone = async () => { await dropFiles('member'); await turnOffAlerts().catch(() => {}); await setToken(null); authChanged(); goStart(); go('/?account=deleted'); };
  // "Delete my account" in Settings lands on the one thing asked for
  if (d && q.delete === '1') return <Page narrow><H1>Delete my account</H1><P quiet>Signed in as {d.email}.</P><Delete start onGone={gone} /><Button kind="quiet" title="Keep my account" onPress={goBack} /></Page>;
  if (!d && a.auth) return <Page narrow reload={a.load}><H1>Your account</H1><P quiet>{a.error}</P><Button icon="log-in" title="Sign in" onPress={() => go('/sign-in')} /><Button kind="quiet" title="Create an account" onPress={() => go('/sign-up')} /></Page>;
  async function everywhere() { const r = await api.signOutEverywhere(); if (!r.ok) return setSaid({ kind: 'bad', text: r.error }); await dropFiles('member'); await setToken(null); authChanged(); goStart(); go('/sign-in?out=1'); }
  return (
    <Page reload={a.load} busy={a.busy}>
      {!d ? (a.error ? <Failed text={a.error} onRetry={a.load} /> : <Loading />) : (<>
        <H1>{d.name ? `Hello, ${d.name.split(' ')[0]}` : 'Your account'}</H1>
        {q.saved === 'password' ? <Note kind="ok">Your new password is saved.</Note> : null}
        <AccountSearch />
        <StillToPay rows={d.owed ?? []} onDone={a.load} />
        <H2>Your slot requests</H2>
        {d.bookings.length === 0 ? (
          <Section><P quiet>No slot requests yet. Requests sent with {d.email} appear here.</P><Button title="Send a slot request" onPress={() => go('/request')} /></Section>
        ) : <Columns>{d.bookings.map((b) => <BookingCard key={b.id} b={b} owes={!!d.owed?.some((o) => o.key === b.number && o.kind === 'balance')} maxMb={d.max_mb} reload={a.load} />)}</Columns>}
        <Columns>
        {d.invoices?.length ? <Section title="Invoices">{d.invoices.map((i) => <Row key={i.number} title={`${i.number}: ${money(i.total_cents)}`} detail={i.status === 'open' ? `${money(i.owed_cents)} to pay${i.due_on ? `, due ${longDate(i.due_on)}` : ''}${i.late ? ', overdue' : ''}` : i.status === 'paid' ? 'Paid' : 'Taken back, nothing to pay'} onPress={() => go(`/invoice/${i.token}`)} />)}</Section> : null}
        {d.gift_cards?.length ? <Section title="Gift cards">{d.gift_cards.map((g) => <Row key={g.number} title={`${money(g.status === 'waiting' ? g.amount_cents : g.balance_cents)}${g.code ? `, ${g.code}` : ''}`} detail={g.mine ? g.line : `From ${g.buyer_name}. ${g.balance_cents ? 'Use the code on the payment page of a slot.' : 'This card is used up.'}`} {...(g.token ? { onPress: () => go(`/gift-cards/${g.token}`) } : {})} />)}</Section> : null}
        {d.notices.length ? <Section title="Updates">{d.notices.map((n, i) => <KV key={i} k={`${n.title}${n.number ? `, ${n.number}` : ''}`} v={dayOf(n.at)} />)}</Section> : null}
        {d.reward_lines?.length ? <Section title="Repeat advertiser saving">{d.reward_lines.map((t, i) => (i ? <P key={t} quiet>{t}</P> : <P key={t}>{t}</P>))}</Section> : null}
        {d.promos.length ? <Section title="Your discounts">{d.promos.map((p) => <KV key={p.code} k={`${p.code}: ${p.label}`} v={p.ends_at ? `Use by ${dayOf(p.ends_at)}` : ''} />)}<P quiet>Add a code to a slot request, or to your quote before you pay.</P></Section> : null}
        <Section title="Documents">
          {d.documents.length === 0 ? <P quiet>Your signed advertising terms appear here after you pay a quote.</P> : d.documents.map((x) => (
            <FileButton key={x.id} title={`${x.kind.includes('advertising_terms') ? `Signed advertising terms, ${x.subject}` : x.subject} (${longDate(x.created_at)})`} path={`/documents/${x.id}/file`} filename={`${x.subject}.pdf`} />))}
        </Section>
        <Section title="Saved card">
          {d.saved_card?.last4 ? (<>
            <P>{(d.saved_card.brand ?? 'Card').replace(/^./, (ch) => ch.toUpperCase())} ending {d.saved_card.last4}, kept for one-tap payment of your next quote.</P>
            <Button kind="quiet" title="Remove my saved card" onPress={async () => { await acct.forgetCard(); a.load(); }} />
          </>) : <P quiet>No card is kept. When you pay a quote, you can choose to keep your card for your next campaign.</P>}
        </Section>
        <Extras />
        <Section title="Email choices and your data">
          <Button title="Choose what we send you" onPress={() => go('/account/notifications')} />
          <Button kind="quiet" title="Details to fix" onPress={() => setSub('details')} />
          <FileButton title="Download my data" path="/account/export" filename="adrunners-my-data.json" />
        </Section>
        <Section title="Your details">
          <P quiet>Signed in as {d.email}.</P>
          <ProfileForm name={d.name ?? ''} business={d.business_name ?? ''} phone={d.phone ?? ''} reload={a.load} />
        </Section>
        </Columns>
        <Says said={said} />
        <Button kind="quiet" title="Sign out" onPress={signOut} />
        <Button kind="quiet" title="Sign out everywhere" onPress={everywhere} />
        <Button kind="quiet" title="Change my password" onPress={() => go('/reset-password')} />
        <Button kind="quiet" title="Help and the advertiser guide" onPress={() => go('/guide')} />
        <P quiet>Questions? Write to {d.support_email}.</P>
        <Delete start={false} onGone={gone} />
      </>)}
    </Page>
  );
}

/** Email, alert and text choices of the signed-in advertiser (the website's /account/notifications). */
export function NotificationsScreen(_: RouteProps) {
  return <Choices />;
}

/** The link at the foot of an email: choices without signing in. */
export function TokenNotificationsScreen({ params }: RouteProps) {
  const token = params.token ?? '';
  const source: ChoiceSource = { load: () => acct.tokenChoices(token) as never, save: (b) => acct.saveTokenChoices(token, b) };
  if (!/^[0-9a-f]{64}$/.test(token)) return <Page><H1>What we send you</H1><Note kind="bad">This link is not valid any more. Open the link in a newer email from us, or sign in and open your email choices in your account.</Note></Page>;
  return <Choices source={source} />;
}
