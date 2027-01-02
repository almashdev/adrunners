import { useState } from 'react';
import { Text, View } from 'react-native';
import { go } from '../../nav';
import { money, longDate } from '../../api';
import { Button, Columns, Empty, Field, Fold, H1, Note, P, Row, success, useTheme } from '../../ui';
import { space, type } from '../../theme';
import type { RouteProps } from '../registry';
import { acct, Check, Chips, KV, Loading, Page, Says, Section, useLoad, type Said } from './controls';
import { DeliveryProof } from './DeliveryProof';
import { FileButton, OfferAnswer, ProblemForm, ProofAnswer, ProofFiles, QuestionAnswer, StillToPay } from './parts';
import { RequestForm } from './forms';
import { ResultsSection } from '../results/ResultsSection';
import { callTime } from '../../dates';
import { untilWords } from '../results/WaitlistScreen';
import { isToken } from '../results/model';
import { res } from '../results/native';
import { ARTWORK_WORDS, CHANGE_KINDS, CHANGE_WORDS, PROOF_WORDS, queryOf, statusWords } from './util';
import type { MyRequest, PayView, TipOffer } from './api';
import { payWithCardSheet } from './native';
import { UseGift } from './SideParts';

const dayOf = longDate;
const cap = (w: string | null) => (w ? w.charAt(0).toUpperCase() + w.slice(1) : 'Card');
const NO_LINK = 'This link is not valid any more. Open the link in a newer email from us.';

/** /request: the slot request form (area, run date and promo may come in the link). */
export function RequestScreen({ path }: RouteProps) {
  const q = queryOf(path), linked = isToken(q.hold) || isToken(q.again);
  const start = useLoad(() => (linked ? res.start(q.hold, q.again) : Promise.resolve({ ok: true as const, data: null })), [q.hold, q.again]);
  if (linked && start.busy && !start.data) return <Page><Loading /></Page>;
  const s = start.data;
  return (
    <Page>
      <H1>Request your slot on a run</H1>
      <P quiet>One business per industry on each run. Sending a request is free and books nothing.</P>
      {s?.hold ? <Note kind="ok">{`This place is held until ${untilWords(s.hold.until)} for you.`}</Note> : null}
      <RequestForm start={s} props={{ area: q.area ?? s?.area ?? '', run: q.run ?? s?.run ?? '', promo: /^[A-Za-z0-9-]{3,24}$/.test(q.promo ?? '') ? q.promo! : '', ref: q.ref ?? '', industry: q.industry ?? '', qty: Number(q.qty) || 0, slot: q.slot ?? '', need: q.need ?? '', pick: q.pick ?? '' }} />
    </Page>
  );
}

function PayQuote({ token, total, r, onPaid }: { token: string; total: string; r: MyRequest; onPaid: () => void }) {
  const [signer, setSigner] = useState(''); const [consent, setConsent] = useState(false); const [keep, setKeep] = useState(false); const [show, setShow] = useState(false);
  const [busy, setBusy] = useState<'saved' | 'card' | null>(null); const [said, setSaid] = useState<Said>(null);
  const saved = r.saved_card?.last4 ? `${cap(r.saved_card.brand)} ending ${r.saved_card.last4}` : null;
  async function pay(useSaved: boolean) {
    setSaid(null);
    if (signer.trim().length < 2) return setSaid({ kind: 'bad', text: 'Type your full name to sign the advertising terms.' });
    if (!consent) return setSaid({ kind: 'bad', text: 'Tick the box to sign the advertising terms electronically.' });
    setBusy(useSaved ? 'saved' : 'card');
    const res = await acct.startPay(token, { signer: signer.trim(), consent, saved: useSaved, keep_card: keep && !useSaved });
    setBusy(null);
    if (!res.ok) return setSaid({ kind: 'bad', text: res.error });
    if (res.data.link) go(`/pay/${res.data.link}`);
    else { success(); setSaid({ kind: 'ok', text: res.data.message }); onPaid(); }
  }
  return (
    <View style={{ gap: space.m }}>
      <Button kind="quiet" title={show ? 'Hide the advertising terms' : `Read the advertising terms you sign (version ${r.terms_version})`} onPress={() => setShow(!show)} />
      {show ? <View style={{ gap: space.s }}>{r.terms.map((t, i) => <Text key={i} style={{ fontWeight: t.t === 'h' ? '700' : '400', paddingLeft: t.t === 'li' ? space.m : 0 }}><P>{t.text}</P></Text>)}</View> : null}
      <Field label="Your full name, as your signature" value={signer} onChangeText={setSigner} autoComplete="name" maxLength={120} />
      <Check label="I sign the advertising terms electronically, including the cancellation and refund rules, and my typed name has the same effect as a signature on paper." value={consent} onChange={setConsent} />
      {!saved ? <Check label="Keep my card for my next campaign (you can remove it from your account at any time)." value={keep} onChange={setKeep} /> : null}
      {saved ? <Button title={`Sign and pay ${total} with ${saved}`} onPress={() => pay(true)} busy={busy === 'saved'} disabled={busy !== null} /> : null}
      <Button kind={saved ? 'quiet' : 'primary'} title={saved ? 'Pay with another card' : `Pay ${total} and book`} onPress={() => pay(false)} busy={busy === 'card'} disabled={busy !== null} />
      <Says said={said} />
    </View>
  );
}

function PromoForm({ token, code, onDone }: { token: string; code: string | null; onDone: () => void }) {
  const [v, setV] = useState(''); const [busy, setBusy] = useState(false); const [said, setSaid] = useState<Said>(null);
  async function run(remove: boolean) { setBusy(true); const r = await acct.promo(token, remove ? '' : v, remove); setBusy(false); setSaid(r.ok ? { kind: 'ok', text: r.data.message } : { kind: 'bad', text: r.error }); if (r.ok) { success(); onDone(); } }
  return (
    <View style={{ gap: space.s }}>
      {code ? <><P>Code <Text style={{ fontWeight: '700' }}>{code}</Text> is on this quote.</P><Button kind="quiet" title="Take the code off" onPress={() => run(true)} busy={busy} /></> : (<>
        <Field label="Promo code" value={v} onChangeText={(x) => setV(x.toUpperCase())} autoCapitalize="characters" maxLength={24} />
        <Button kind="quiet" title="Apply" onPress={() => run(false)} busy={busy} disabled={!v.trim()} /></>)}
      <Says said={said} />
    </View>
  );
}

function ChangeForm({ token, runs, paid, refund, onDone }: { token: string; runs: Array<{ id: string; label: string }>; paid: boolean; refund: string | null; onDone: () => void }) {
  const [kind, setKind] = useState('move_run'); const [run, setRun] = useState(''); const [note, setNote] = useState(''); const [busy, setBusy] = useState(false); const [said, setSaid] = useState<Said>(null);
  if (said?.kind === 'ok') return <Says said={said} />;
  async function send() {
    if ((kind === 'move_run' || kind === 'extra_run') && runs.length && !run) return setSaid({ kind: 'bad', text: 'Pick a run date.' });
    if (kind === 'other' && !note.trim()) return setSaid({ kind: 'bad', text: 'Tell us what to change.' });
    setBusy(true); setSaid(null);
    const r = await acct.change(token, { kind, run_id: run || null, note });
    setBusy(false);
    setSaid(r.ok ? { kind: 'ok', text: r.data.message } : { kind: 'bad', text: r.error });
    if (r.ok) { success(); onDone(); }
  }
  return (
    <View style={{ gap: space.m }}>
      <Chips label="What would you like?" value={kind} onChange={setKind} options={CHANGE_KINDS.filter(([k]) => k !== 'extra_run' || paid).map(([id, label]) => ({ id, label }))} />
      {kind === 'move_run' || kind === 'extra_run' ? (runs.length ? <Chips label="Run date" value={run} onChange={setRun} options={runs.map((x) => ({ id: x.id, label: x.label }))} /> : <P quiet>No other run in your area has room right now. Tell us under Something else and we find a date.</P>) : null}
      {kind === 'cancel' ? <P>{refund ? `By our cancellation terms, ${refund} comes back to you.` : 'Nothing was paid, so your request is cancelled at once.'}</P> : null}
      <Field label={kind === 'other' ? 'What should we change?' : 'Anything we should know (optional)'} value={note} onChangeText={setNote} multiline numberOfLines={3} maxLength={1000} />
      <Says said={said} />
      <Button kind={kind === 'cancel' ? 'quiet' : 'primary'} title={kind === 'cancel' ? 'Cancel this slot' : 'Send my request'} onPress={send} busy={busy} />
    </View>
  );
}

/** One tap for a new price when the old quote can no longer be paid. */
function AskFreshQuote({ token, onDone }: { token: string; onDone: () => void }) {
  const [busy, setBusy] = useState(false); const [said, setSaid] = useState<Said>(null);
  async function ask() { setBusy(true); const r = await acct.change(token, { kind: 'new_quote', run_id: null, note: '' }); setBusy(false); setSaid(r.ok ? { kind: 'ok', text: r.data.message } : { kind: 'bad', text: r.error }); if (r.ok) { success(); onDone(); } }
  return <View style={{ gap: space.s }}><Says said={said} /><Button title="Ask for a fresh quote" onPress={ask} busy={busy} /></View>;
}

/** Leave a tip on a delivered run: one of the choices or a typed amount, then the pay screen. */
function TipForm({ token, tip }: { token: string; tip: TipOffer }) {
  const opts = tip.options.map((o) => ({ id: `${o.percent_bp}:${o.cents}`, label: `${o.percent_bp / 100}% ${money(o.cents)}` }));
  const [pick, setPick] = useState(opts.length ? opts[Math.floor((opts.length - 1) / 2)]!.id : 'other'); const [amount, setAmount] = useState(''); const [busy, setBusy] = useState(false); const [said, setSaid] = useState<Said>(null);
  async function send() {
    if (pick === 'other' && !amount.trim()) return setSaid({ kind: 'bad', text: 'Type an amount in dollars.' });
    setBusy(true); setSaid(null);
    const r = await acct.startTip(token, pick === 'other' ? { amount } : { pick });
    setBusy(false);
    if (r.ok) go(`/pay/${r.data.link}`); else setSaid({ kind: 'bad', text: r.error });
  }
  return (
    <Section title={tip.title}>
      <P quiet>{tip.body}</P>
      <Chips label="Tip amount" value={pick} onChange={setPick} options={[...opts, { id: 'other', label: 'Other' }]} />
      {pick === 'other' ? <Field label="Amount, dollars" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" maxLength={12} /> : null}
      <Says said={said} />
      <Button title="Leave this tip" onPress={send} busy={busy} />
    </Section>
  );
}

/** One slot request by its long link (works signed out): status, quote, payment, proof, campaign, changes and updates. */
export function MyRequest({ token, sent, used }: { token: string; sent?: boolean; /** cents a gift card just paid */ used?: number }) {
  const { c } = useTheme();
  const m = useLoad(() => acct.myRequest(token), [token]);
  const r = m.data;
  if (!r) return <Page>{m.error ? <><Empty title={m.missing ? 'That page was not found' : 'Something went wrong'} body={m.missing ? NO_LINK : m.error} />{m.missing ? <Button title="Your account" onPress={() => go('/account')} /> : <Button title="Try again" onPress={m.load} />}</> : <Loading />}</Page>;
  const open = !['cancelled', 'delivered'].includes(r.status);
  const waiting = r.changes.some((x) => x.status === 'waiting');
  const quoteOpen = r.quote_open;
  const balance = r.owed?.find((o) => o.kind === 'balance');
  const asked = !r.paid_at && ['requested', 'quoted'].includes(r.status);   // booked by hand: the rest may have come another way
  const total = money(r.balance_cents);
  const rows: Array<[string, string | null]> = [['Request', r.number], ['Status', statusWords(r)], ['Area', r.area], ['Run date', r.run_date ? longDate(r.run_date) : 'To be confirmed'], ['Slot', r.slot_type],
    ['Doors', r.quantity ? r.quantity.toLocaleString('en-CA') : null], ['Estimate', !r.quote_cents && r.estimate_cents ? money(r.estimate_cents) : null], r.own_prints ? ['Pieces', 'You bring them, printed'] : ['Artwork', ARTWORK_WORDS[r.artwork_status] ?? r.artwork_status],
    [r.own_prints ? 'Pieces due' : 'Artwork due', r.artwork_due && !r.paid_at ? null : r.artwork_due ? longDate(r.artwork_due) : null], ['Proof', (r.own_prints || r.artwork_status === 'missing') && r.proof_status === 'none' ? null : PROOF_WORDS[r.proof_status] ?? r.proof_status]];
  return (
    <Page reload={m.load} busy={m.busy}>
      <H1>{sent ? 'Your request is in' : `Request ${r.number}`}</H1>
      {used ? <Note kind="ok">{`Your gift card paid ${money(used)}.`}</Note> : null}
      {sent ? <Note kind="ok">Thanks. {r.reply_promise} We also sent this page to your email.</Note> : null}
      {balance ? <StillToPay rows={[balance]} onDone={m.load} /> : null}
      <Columns>
      <Section><View>{rows.map(([k, v]) => <KV key={k} k={k} v={v} />)}</View></Section>
      {r.info_ask ? <Section title="We have a question"><P>{r.info_ask}</P><QuestionAnswer token={token} onDone={m.load} /></Section> : null}
      {r.call_at || r.can_call ? <Section title={r.call_at ? 'We call you' : 'Talk to us'}><P>{r.call_at ? `${callTime(r.call_at)}, Toronto time.` : 'Pick a day and a time, and we call you about this request.'}</P><Button kind="quiet" icon="phone" title={r.call_at ? 'Change or cancel the call' : 'Pick a time for a call'} onPress={() => go(`/call/${token}`)} /></Section> : null}
      {r.offer ? (
        <Section title="Can your slot move?">
          <P>{`We ask to move your slot from ${longDate(r.offer.old_run_date)} to ${longDate(r.offer.new_run_date)}. Your price stays the same. Answer by ${dayOf(r.offer.until)}. No answer means it stays.`}</P>
          {r.offer.note ? <P quiet>{r.offer.note}</P> : null}
          <OfferAnswer token={token} onDone={m.load} />
        </Section>) : null}
      {r.quote_cents ? (
        <Section title={balance ? 'Your price' : r.paid_at ? 'Your receipt' : 'Your quote'}>
          <View>
          {r.base_cents && r.base_cents !== r.quote_cents ? <KV k="Slot price" v={money(r.base_cents)} /> : null}
          {r.bundle_cents > 0 ? <KV k="Bundle saving" v={`-${money(r.bundle_cents)}`} /> : null}
          {r.late_cents > 0 ? <KV k="Late booking" v={money(r.late_cents)} /> : null}
          {r.reward_cents > 0 ? <KV k="Repeat advertiser saving" v={`-${money(r.reward_cents)}`} /> : null}
          {r.promo_cents > 0 ? <KV k={`Code ${r.promo_code}`} v={`-${money(r.promo_cents)}`} /> : null}
          <KV k="Price" v={money(r.quote_cents)} /><KV k="HST" v={money(r.tax_cents ?? 0)} /><KV k="Total" v={money(r.total_cents ?? 0)} strong />
          {r.paid_at && !r.money ? <KV k="Paid" v={dayOf(r.paid_at)} /> : r.quote_expires_at && r.status === 'quoted' ? <KV k="Pay by" v={dayOf(r.quote_expires_at)} /> : null}
          {(balance || asked) && r.paid_cents > 0 ? <><KV k="Paid so far" v={money(r.paid_cents)} /><KV k="Left to pay" v={money(r.balance_cents)} strong /></> : null}
          {r.refunded_cents > 0 ? <KV k="Refunded" v={money(r.refunded_cents)} /> : null}
          {r.credit_cents ? <KV k="Coming back to you" v={money(r.credit_cents)} /> : null}
          </View>
          {r.credit_cents ? <P quiet>Your price came down after you paid. A person checks the refund, then it goes back the way you paid.</P> : null}
          {r.price_changes?.map((x) => <P key={x.at} quiet>{`${dayOf(x.at)}: ${x.reason ?? ''}. The total went from ${money(x.from_cents)} to ${money(x.to_cents)}.`}</P>)}
          {r.quote_note && !r.paid_at ? <P>{r.quote_note}</P> : null}
          {r.promo_problem ? <Note kind="bad">Your code {r.promo_code}: {r.promo_problem} Take it off to pay the new total.</Note> : null}
          {quoteOpen && r.promo_code && r.reward_cents > 0 && r.promo_cents === 0 ? <P quiet>{`Your repeat advertiser saving takes off as much as the code ${r.promo_code} or more, so the code is not used here.`}</P> : null}
          {quoteOpen && !r.stop ? <PromoForm token={token} code={r.promo_code} onDone={m.load} /> : null}
          {r.terms_signed && r.paid_at ? <P quiet>You signed the advertising terms. The signed copy is under Documents in your account.</P> : null}
          {r.told ? <Note kind={r.told.waiting ? 'ok' : 'warn'}>{r.told.message}</Note> : null}
          {asked && r.paid_cents > 0 && r.balance_cents === 0 ? <Note kind="ok">We have your payment. A person on our team confirms your slot and writes to you.</Note> : r.stop ? <><Note kind="warn">{r.stop.text}</Note>{r.stop.ask ? <AskFreshQuote token={token} onDone={m.load} /> : null}</> : quoteOpen || (r.status === 'quoted' && !r.paid_at && r.balance_cents > 0 && r.paid_cents > 0) ? <PayQuote token={token} total={total} r={r} onPaid={m.load} /> : null}
          <FileButton title={r.paid_at ? 'Receipt (PDF)' : 'Invoice (PDF)'} path={`/my-request/${token}/receipt`} filename={`${r.number}.pdf`} signedIn={false} />
        </Section>) : null}
      {r.tip ? <TipForm token={token} tip={r.tip} /> : null}
      {r.proof_status === 'sent' ? (
        <Section title="Check your proof">
          <ProofFiles number={r.number} token={token} />
          {r.proof_note ? <P quiet>{r.proof_note}</P> : null}
          <ProofAnswer token={token} onDone={m.load} />
        </Section>) : null}
      {r.proof_status === 'approved' || r.proof_status === 'changes' ? <Section><Text style={{ color: c.text, fontSize: type.body, fontWeight: '600' }}>{r.proof_status === 'approved' ? 'Your proof is approved and goes to print.' : 'Thank you. We are making the changes you asked for and send you a new proof.'}</Text></Section> : null}
      <DeliveryProof token={token} delivered={r.status === 'delivered'} />
      <ResultsSection token={token} artwork={!r.own_prints && !['approved', 'received'].includes(r.artwork_status) && !['printed', 'delivered', 'cancelled'].includes(r.status)} />
      {r.campaign ? (
        <Section title={`Campaign ${r.campaign.number}`}>
          <P quiet>Slots booked together share the bundle saving.</P>
          {r.campaign.slots.map((s) => (
            <View key={s.number}>
              <Row title={s.token === token ? `${s.number} (this slot)` : s.number} detail={[s.area, s.run_date ? longDate(s.run_date) : null, statusWords(s)].filter(Boolean).join(', ')} last onPress={s.token === token ? undefined : () => go(`/my-request/${s.token}`)} />
            </View>))}
        </Section>) : null}
      {open || r.changes.length > 0 ? (
        <Section title="Change, extra run or cancel">
          {r.changes.map((x) => (
            <View key={x.id} style={{ gap: 2, paddingVertical: space.xs }}>
              <KV k={`${x.what}${x.run_date ? `, ${longDate(x.run_date)}` : ''}`} v={CHANGE_WORDS[x.status] ?? x.status} />
              {x.answer ? <P quiet>{x.answer}</P> : null}
              {x.new_token ? <Button kind="quiet" title={`Open extra run ${x.new_number}`} onPress={() => go(`/my-request/${x.new_token}`)} /> : null}
            </View>))}
          {open && !waiting ? <ChangeForm token={token} paid={!!r.paid_at} refund={r.cancel_refund_cents ? money(r.cancel_refund_cents) : r.paid_cents > 0 ? money(0) : null} runs={r.runs.map((x) => ({ id: x.id, label: longDate(x.run_date) }))} onDone={m.load} /> : null}
        </Section>) : null}
      {r.can_report || r.problems?.length ? (
        <Section title={r.can_report ? 'Report a problem' : 'Problems'}>
          {r.problems?.map((x) => (
            <View key={x.id} style={{ gap: 2, paddingVertical: space.xs }}>
              <KV k={`${x.what}, ${dayOf(x.created_at)}`} v={x.state ?? (x.status === 'resolved' ? 'Answered' : 'With our team')} />
              {x.body ? <P quiet>{x.body}</P> : null}
              {x.updates?.map((u) => <P key={u.at}>{`${dayOf(u.at)}: ${u.text}`}</P>)}
              {x.answer ? <P>{`Our answer: ${x.answer}`}</P> : null}
            </View>))}
          {r.can_report && r.problem_kinds ? <ProblemForm token={token} kinds={r.problem_kinds} onDone={m.load} /> : null}
        </Section>) : null}
      {r.notices.length ? <Section title="Updates"><View>{r.notices.map((n, i) => <KV key={i} k={n.title} v={dayOf(n.at)} />)}</View></Section> : null}
      </Columns>
      <P quiet>{r.estimate_note} {r.own_prints ? 'See' : 'Upload artwork and see'} every request in your account. Questions? Write to {r.support_email}.</P>
      <Button kind="quiet" title="Your account" onPress={() => go('/account')} />
      <Button kind="quiet" title="Back to the AdRunners home page" onPress={() => go('/')} />
    </Page>
  );
}
export function MyRequestScreen({ path, params }: RouteProps) {
  return <MyRequest token={params.token ?? ''} sent={queryOf(path).sent === '1'} used={Number(queryOf(path).gift) || 0} />;
}

/** "I sent an e-Transfer": the amount and the bank's reference go to Finance, who look for the money. */
function TransferSent({ link, amount, onDone }: { link: string; amount: string; onDone: () => void }) {
  const [sum, setSum] = useState(amount); const [ref, setRef] = useState(''); const [busy, setBusy] = useState(false); const [said, setSaid] = useState<Said>(null);
  async function send() {
    setBusy(true); setSaid(null);
    const r = await acct.transferSent(link, sum, ref);
    setBusy(false);
    setSaid(r.ok ? { kind: 'ok', text: r.data.message } : { kind: 'bad', text: r.error });
    if (r.ok) { success(); onDone(); }
  }
  return (
    <View style={{ gap: space.s }}>
      <P>Already sent it? Tell us and we look for it right away.</P>
      <Field label="Amount you sent, dollars" value={sum} onChangeText={setSum} keyboardType="decimal-pad" maxLength={12} />
      <Field label="Bank reference number (optional)" value={ref} onChangeText={setRef} autoCapitalize="characters" maxLength={40} />
      <Says said={said} />
      <Button title="I sent an e-Transfer" onPress={send} busy={busy} disabled={!sum.trim()} />
    </View>
  );
}

/** The card page of a pay link. The card is typed into the payment provider's own native sheet: AdRunners never sees it. */
export function PayScreen({ path, params }: RouteProps) {
  const link = params.token ?? '';
  const v = useLoad(() => acct.payView(link), [link]);
  const [busy, setBusy] = useState(false); const [said, setSaid] = useState<Said>(null);
  const d = v.data;
  if (!d) return <Page>{v.error ? <><Empty title={v.missing ? 'That page was not found' : 'Something went wrong'} body={v.missing ? NO_LINK : v.error} />{v.missing ? <Button title="Your account" onPress={() => go('/account')} /> : <Button title="Try again" onPress={v.load} />}</> : <Loading />}</Page>;
  const total = money(d.total_cents);
  async function pay() {
    if (!d?.card) return;
    setBusy(true); setSaid(null);
    const r = await payWithCardSheet(d.card, d.total_cents, `Pay ${total}`);
    if (!r.ok) { setBusy(false); return setSaid({ kind: 'bad', text: r.message ?? 'The card was not accepted. Try another card.' }); }
    const done = await acct.settle(link);
    setBusy(false);
    if (done.ok) { success(); v.load(); } else setSaid({ kind: 'bad', text: done.error });
  }
  const tell = d.tell ? <>{d.told ? <Note kind={d.told.waiting ? 'ok' : 'warn'}>{d.told.message}</Note> : null}{d.told?.waiting ? null : <TransferSent link={link} amount={(d.total_cents / 100).toFixed(2)} onDone={v.load} />}</> : null;
  if (d.plan) return <PlanPay d={d} total={total} reload={v.load} pay={pay} busy={busy} said={said} />;
  const side = d.side, it = side === 'invoice' ? `Invoice ${d.number}` : side === 'gift' ? `Gift card ${d.number}` : `Slot ${d.number}`, used = Number(queryOf(path).gift) || 0;
  const from = side === 'invoice' ? 'the invoice' : side === 'gift' ? 'your gift card' : 'your request';
  const open = <Button title={`Open ${from}`} onPress={() => go(side === 'invoice' ? `/invoice/${d.token}` : side === 'gift' ? `/gift-cards/${d.token}` : `/my-request/${d.token}`)} />;
  const rows: Array<[string, string | null]> = side ? [[side === 'invoice' ? 'Invoice' : 'Gift card', d.number], [side === 'invoice' ? 'For' : 'From', d.name ?? null], ['Already paid', d.paid_before_cents ? money(d.paid_before_cents) : null], [d.paid_before_cents ? 'Left to pay' : 'Total', total]] : [['Request', d.number], ['Area', d.area], ['Run date', d.run_date ? longDate(d.run_date) : null], ['Slot', d.slot_type ?? null], ['Doors', d.quantity ? d.quantity.toLocaleString('en-CA') : null],
    ['Price', d.quote_cents ? money(d.quote_cents) : null], ['HST', d.tax_cents ? money(d.tax_cents) : null], ['Already paid', d.paid_before_cents ? `-${money(d.paid_before_cents)}` : null], [d.tip ? 'Your tip' : d.paid_before_cents ? 'Left to pay' : 'Total', total]];
  return (
    <Page reload={v.load} busy={v.busy}>
      <H1>{side ? (d.mode === 'paid' ? 'Thank you' : side === 'invoice' ? 'Pay your invoice' : 'Pay for your gift card') : d.tip ? (d.mode === 'paid' ? 'Thank you' : 'Leave your tip') : d.mode === 'paid' ? (d.extra ? 'Thank you' : 'You are booked') : d.mode === 'held' ? 'We have your payment' : d.extra ? 'Pay what is left' : 'Pay for your slot'}</H1>
      <Columns>
      <Section><View>{rows.map(([k, x]) => <KV key={k} k={k} v={x} strong={x === total} />)}</View></Section>
      {d.mode === 'paid' ? (
        <Section><Note kind="ok">{side ? `${it} is paid.${side === 'gift' && d.paid_up ? ' The card is ready to use.' : ''}` : d.extra ? `Slot ${d.number} is paid.${d.paid_up ? ' Nothing is left to pay.' : ''}` : d.tip ? `Your tip of ${total} is paid.` : `Paid: ${total}. Slot ${d.number} is booked on the run.`}</Note><P>{side || d.extra ? 'Your receipt is on its way by email.' : d.tip ? 'It goes to the people who worked on your run. Your receipt is on its way by email.' : d.own_prints ? 'Your receipt is on its way by email. Next, send us your printed pieces.' : 'Your receipt is on its way by email. Next, upload your artwork and approve the proof.'}</P>{open}</Section>
      ) : d.mode === 'held' ? (
        <Section><P>Your payment of {total} came in after this link closed, so {d.extra ? 'it is not counted yet' : 'the slot is not booked yet'}. Your money is safe. A person {d.extra ? 'counts it' : 'books your slot'} or sends the money back, and writes to you either way.</P>{open}</Section>
      ) : d.mode === 'closed' ? (
        <Section><P>This payment link is no longer open. Start again from {from}.</P>{open}{tell}</Section>
      ) : (
        <Section title={d.mode === 'etransfer' ? 'Interac e-Transfer' : 'Card'}>
          {used > 0 ? <Note kind="ok">{`Your gift card paid ${money(used)}. ${total} is left to pay.`}</Note> : null}
          {d.mode === 'card' ? <><P quiet>Your card details open in our payment provider's secure form when you press the button.</P><Says said={said} /><Button title={`Pay ${total}`} onPress={pay} busy={busy} /></>
            : d.mode === 'etransfer' && d.etransfer ? (<>
              <Note kind="warn">Card payments are paused for a short while. {side ? 'Pay' : d.tip ? 'Send your tip' : d.extra ? 'Pay what is left' : 'Pay for your slot'} by Interac e-Transfer instead.</Note>
              {d.etransfer.steps ? d.etransfer.steps.map((s, i) => <P key={s}>{`${i + 1}. ${s}`}</P>) : <P>Write to {d.etransfer.email} with {d.etransfer.reference} and we will send you a way to pay. Nothing has been charged.</P>}
              {tell}
            </>) : <Note kind="bad">The card form could not be shown. Pull down to reload in a moment.</Note>}
          {d.mode !== 'etransfer' && d.etransfer?.steps ? (d.told?.waiting ? tell : <Fold title="Pay by Interac e-Transfer instead" open={!!d.told}>{d.etransfer.steps.map((s, i) => <P key={s}>{`${i + 1}. ${s}`}</P>)}{tell}</Fold>) : null}
          {d.gifts ? <Fold title="Use a gift card"><UseGift link={link} /></Fold> : null}
          {d.mode === 'etransfer' ? null : <P quiet>Your card details go straight to our payment provider. AdRunners never sees or stores the card number.</P>}
        </Section>)}
      </Columns>
    </Page>
  );
}

/** A sales person's plan (REQ-115): paid by card only, then back to My page. */
function PlanPay({ d, total, reload, pay, busy, said }: { d: PayView; total: string; reload: () => void; pay: () => void; busy: boolean; said: Said }) {
  const back = <Button kind={d.mode === 'card' ? 'quiet' : 'primary'} title="Open my page" onPress={() => go('/staff/my-page')} />;
  return (
    <Page reload={reload}>
      <H1>{d.mode === 'paid' ? 'Your plan is on' : 'Pay for your plan'}</H1>
      <Section><View><KV k="Receipt" v={d.number} /><KV k="Plan" v={d.title ?? 'Plan'} /><KV k="HST in the price" v={money(d.tax_cents ?? 0)} /><KV k="Total" v={total} strong last /></View></Section>
      <Section>
        {d.mode === 'paid' ? <Note kind="ok">{`Paid: ${total}. Your receipt is on its way by email. The plan renews each month from this card until you stop it.`}</Note>
          : d.mode === 'card' ? <><P quiet>Your card details open in our payment provider's secure form when you press the button. The provider keeps the card for the next months. AdRunners never sees or stores the number.</P><Says said={said} /><Button title={`Pay ${total}`} onPress={pay} busy={busy} /></>
          : d.mode === 'unavailable' ? <Note kind="warn">Card payments are off right now. Nothing was charged. Try again later from your page.</Note> : <P>This payment link is no longer open. Start again from your page.</P>}
        {back}
      </Section>
    </Page>
  );
}

/** Rate a delivered slot: opened from the delivered email, the long link is the key. */
export function ReviewScreen({ params }: RouteProps) {
  const token = params.token ?? '';
  const v = useLoad(() => acct.review(token), [token]);
  const [rating, setRating] = useState(0); const [body, setBody] = useState(''); const [busy, setBusy] = useState(false); const [said, setSaid] = useState<Said>(null); const [url, setUrl] = useState<string | null>(null);
  const d = v.data;
  if (!d) return <Page>{v.error ? <Empty title={v.missing ? 'That page was not found' : 'Something went wrong'} body={v.missing ? NO_LINK : v.error} /> : <Loading />}</Page>;
  async function send() {
    if (!rating) return setSaid({ kind: 'bad', text: 'Pick how many stars.' });
    setBusy(true); setSaid(null);
    const r = await acct.sendReview(token, rating, body);
    setBusy(false);
    if (r.ok) { success(); setSaid({ kind: 'ok', text: r.data.message }); setUrl(r.data.public_url); } else setSaid({ kind: 'bad', text: r.error });
  }
  return (
    <Page narrow>
      <H1>How did the delivery go?</H1>
      <Section>
        <P quiet>Request {d.number}{d.area ? `, ${d.area}` : ''}</P>
        {d.rating ? <Note kind="ok">You rated this delivery {d.rating} out of 5. Thank you.</Note>
          : !d.delivered ? <P>Your slot is not delivered yet. We email you the moment it is, with a link to come back here.</P>
          : said?.kind === 'ok' ? (<><Says said={said} />{url ? <Button kind="quiet" title="Share it publicly too" onPress={() => go(url)} /> : null}</>) : (<>
            <Chips label="How did the delivery go?" value={rating ? String(rating) : ''} onChange={(x) => setRating(Number(x))} options={[1, 2, 3, 4, 5].map((n) => ({ id: String(n), label: `${n} ${n === 1 ? 'star' : 'stars'}` }))} />
            <Field label="Anything to add? (optional)" value={body} onChangeText={setBody} multiline numberOfLines={4} maxLength={2000} />
            <P quiet>We may show a review on our website with your area and industry, never with your name.</P>
            <Says said={said} />
            <Button title="Send my review" onPress={send} busy={busy} />
          </>)}
      </Section>
    </Page>
  );
}

/** One-tap unsubscribe: the signed values of the email's link (e and s) are sent to the server, as the site's page does on load. */
export function UnsubscribeScreen({ path }: RouteProps) {
  const q = queryOf(path);
  const r = useLoad(() => (q.e && q.s ? acct.unsubscribe(q.e, q.s) : Promise.resolve({ ok: false as const, error: 'The unsubscribe link is incomplete. Open it again from the email, or write to us and we will take you off the list.', code: 'bad_request' })), [q.e, q.s]);
  return (
    <Page narrow>
      <H1>{r.data ? 'You are unsubscribed' : r.busy ? 'One moment' : 'This link did not work'}</H1>
      {r.busy && !r.data && !r.error ? <Loading /> : <P quiet>{r.data ? r.data.message : r.error}</P>}
      <Button title="Go to the AdRunners home page" onPress={() => go('/')} />
    </Page>
  );
}
