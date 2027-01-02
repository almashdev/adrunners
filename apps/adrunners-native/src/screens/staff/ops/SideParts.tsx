import { useState } from 'react';
import { View } from 'react-native';
import { amountText } from '@almash/kit/native-app/typing';
import { Badge, Button, Field, H2, KV, Note, P, success, SwitchRow } from '../../../ui';
import { Choice, DateField } from '../../../pick';
import { space } from '../../../theme';
import { refusedSay, SaidNote, type Said } from '../SaidNote';
import { staffApi } from '../session';
import { when } from '../words';
import { ActButton, ActForm, Line, StaffBadge } from './parts';
import { ANYWAY } from './PayFix';
import { centsToDollars, dollarsCents, METHODS, opts } from './util';

// Invoices to anyone and gift cards (0195): the form of an invoice, and the money of one invoice or card (the site's Side.tsx and SideMoney.tsx).
export interface Person { name: string; email: string; kind: string }
export interface Draft { id: string; bill_to: string; contact_name: string | null; email: string | null; address: string | null; note: string | null; due_on: string | null; lines: Array<{ label: string; quantity: number; unit_cents: number }> }
export interface SidePay { payments: Array<{ id: string; kind: string; method: string; status: string; cents: number; refunded_cents: number; card: string | null; note: string | null; at: string; can_take_back: boolean }>; refunds: Array<{ id: string; amount_cents: number; reason: string; status: string; by_hand: boolean; at_bank?: boolean }>; extra_cents: number }

/** Where an invoice stands. */
export const InvoiceBadge = ({ status, late }: { status: string; late: boolean }) => (late ? <Badge kind="bad">Overdue</Badge> : <StaffBadge status={status} />);

const num = (v: string) => { const n = Number(amountText(v)); return Number.isFinite(n) ? n : 0; };
export function InvoiceForm({ people, rate, due, draft, onDone }: { people: Person[]; rate: number; due: string; draft?: Draft; onDone: () => void }) {
  const blank = { label: '', quantity: '1', unit: '' };
  const start = () => ({ bill_to: draft?.bill_to ?? '', email: draft?.email ?? '', contact_name: draft?.contact_name ?? '', address: draft?.address ?? '', note: draft?.note ?? '', due_on: draft?.due_on ?? due });
  const [f, setF] = useState(start); const [lines, setLines] = useState(() => (draft?.lines.length ? draft.lines.map((l) => ({ label: l.label, quantity: String(l.quantity), unit: centsToDollars(l.unit_cents) })) : [blank]));
  const [send, setSend] = useState(true); const [busy, setBusy] = useState(false); const [said, setSaid] = useState<Said | null>(null);
  const set = (k: keyof typeof f) => (v: string) => setF((p) => ({ ...p, [k]: v }));
  const line = (n: number, k: keyof typeof blank) => (v: string) => setLines((a) => a.map((l, i) => (i === n ? { ...l, [k]: v } : l)));
  const sub = lines.reduce((t, l) => t + Math.round(num(l.quantity) * num(l.unit) * 100), 0), tax = Math.round((sub * rate) / 10000);
  async function save() {
    setBusy(true); setSaid(null);
    const r = await staffApi.act('invoice_save', { ...(draft ? { id: draft.id } : {}), ...f, lines: JSON.stringify(lines), ...(send ? { send: 'on' } : {}) });
    setBusy(false);
    if (!r.ok) return setSaid(refusedSay(r));
    success(); setSaid({ ok: true, m: r.data.message }); if (!draft) { setF(start()); setLines([blank]); } onDone();
  }
  return (
    <View style={{ gap: space.m }}>
      {people.length ? <Choice label="Someone we know (optional)" value={people.some((p) => p.email === f.email) ? f.email : ''} onChange={(v) => { const p = people.find((x) => x.email === v); if (p) setF((o) => ({ ...o, bill_to: p.name, email: p.email })); }} options={people.map((p) => ({ id: p.email, label: `${p.name} (${p.kind.toLowerCase()})` }))} /> : null}
      <Field label="Person or company" value={f.bill_to} onChangeText={set('bill_to')} maxLength={120} />
      <Field label="Email" value={f.email} onChangeText={set('email')} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} maxLength={200} />
      <Field label="Contact (optional)" value={f.contact_name} onChangeText={set('contact_name')} maxLength={120} />
      <Field label="Address (optional)" value={f.address} onChangeText={set('address')} maxLength={300} />
      <DateField label="Due day" value={f.due_on} onChange={set('due_on')} clear={false} />
      {lines.map((l, n) => (
        <View key={n} style={{ gap: space.s }}>
          <H2>{`Line ${n + 1}, before HST`}</H2>
          <Field label="What for" value={l.label} onChangeText={line(n, 'label')} maxLength={200} />
          <Field label="How many" value={l.quantity} onChangeText={line(n, 'quantity')} keyboardType="decimal-pad" maxLength={12} />
          <Field label="Price of one, dollars" value={l.unit} onChangeText={line(n, 'unit')} keyboardType="decimal-pad" maxLength={12} />
          {lines.length > 1 ? <Button kind="quiet" title={`Take line ${n + 1} off`} onPress={() => setLines((a) => a.filter((_, i) => i !== n))} /> : null}
        </View>))}
      {lines.length < 30 ? <Button kind="quiet" title="Add a line" onPress={() => setLines((a) => [...a, blank])} /> : null}
      <View><KV k="Lines" v={dollarsCents(sub)} /><KV k="HST" v={dollarsCents(tax)} /><KV k="Total" v={dollarsCents(sub + tax)} strong last /></View>
      <Field label="Note on the invoice (optional)" value={f.note} onChangeText={set('note')} multiline numberOfLines={2} maxLength={1000} />
      <SwitchRow label="Email it now. Once it is sent it stays as it is." value={send} onChange={setSend} />
      {said ? <SaidNote said={said} /> : null}
      <Button title={draft ? 'Save the invoice' : 'Make the invoice'} onPress={save} busy={busy} />
    </View>
  );
}

const REFUND: Record<string, string> = { waiting: 'waits for an Admin under Approvals', approved: 'approved', declined: 'declined', done: 'sent', failed: 'refused by the payment provider' };
const way = (y: { kind: string; method: string; card: string | null }) => (y.kind === 'manual' ? METHODS[y.method] ?? 'by hand' : y.card ?? 'card');
export function SideMoney({ s, number, owed, admin, refund, onDone }: { s: SidePay; number: string; owed: number; admin: boolean; refund: { cents: number; whole: boolean; what: string } | null; onDone: () => void }) {
  const live = s.payments.filter((y) => y.status === 'succeeded' && y.cents > y.refunded_cents);
  return (
    <View style={{ gap: space.s }}>
      {s.extra_cents > 0 ? <Note kind="warn">{`${dollarsCents(s.extra_cents)} came in that nothing asked for. Send it back below.`}</Note> : null}
      {s.payments.map((y) => (
        <View key={y.id} style={{ gap: space.xs }}>
          <Line sub={`${when(y.at)}${y.note ? `: ${y.note}` : ''}`}>{`${dollarsCents(y.cents)}, ${way(y)}${y.status === 'canceled' ? ', taken back' : ''}${y.refunded_cents ? `, refunded ${dollarsCents(y.refunded_cents)}` : ''}`}</Line>
          {y.can_take_back ? <ActForm title={`Recorded by mistake: ${dollarsCents(y.cents)}`} action="side_take_back" extra={{ payment_id: y.id }} send="Take it back" fields={[{ name: 'reason', label: 'Why', required: true, max: 300, hint: 'No money moves. It stays in the history and they get one email.' }]} onDone={onDone} /> : null}
        </View>))}
      {s.refunds.map((a) => <P key={a.id} quiet>{`Refund ${dollarsCents(a.amount_cents)}: ${a.at_bank ? 'sent, waiting for the bank' : REFUND[a.status] ?? a.status} (${a.reason})`}</P>)}
      {s.refunds.filter((a) => !a.by_hand && !a.at_bank && a.status === 'approved').map((a) => <ActButton key={a.id} label={`Try the refund of ${dollarsCents(a.amount_cents)} again`} name="refund_retry" p={{ id: a.id }} confirm="The payment provider did not confirm it. It is never made twice." onDone={onDone} />)}
      {s.refunds.filter((a) => a.by_hand && a.status === 'approved').map((a) => (admin ? <ActForm key={a.id} title={`Record ${dollarsCents(a.amount_cents)} as sent back`} action="refund_sent" extra={{ id: a.id }} send="Record it as sent" fields={[{ name: 'method', label: 'How it was sent', kind: 'select', options: opts(METHODS), required: true }, { name: 'reference', label: 'Reference', max: 120 }]} onDone={onDone} /> : <P key={a.id} quiet>{`An Admin sends ${dollarsCents(a.amount_cents)} back by hand and records it here.`}</P>))}
      {owed > 0 ? <ActForm title="Record a payment" action="side_payment" extra={{ ref: number }} send="Record the payment" initial={{ amount: centsToDollars(owed), method: 'etransfer' }} fields={[{ name: 'amount', label: 'Amount received, dollars', kind: 'money', required: true }, { name: 'method', label: 'How', kind: 'select', options: opts(METHODS), required: true }, { name: 'note', label: 'Reference', max: 500 }, ANYWAY]} onDone={onDone} /> : null}
      {refund && live.length ? <ActForm title={refund.what} action="side_refund_ask" extra={{ ref: number, ...(refund.whole ? { amount: centsToDollars(refund.cents) } : {}), ...(live.length === 1 ? { payment_id: live[0]!.id } : {}) }} send={admin ? 'Refund' : 'Ask for the refund'} initial={s.extra_cents > 0 ? { amount: centsToDollars(s.extra_cents) } : undefined} onDone={onDone}
        before={refund.whole ? () => <P>{`${dollarsCents(refund.cents)} goes back the way it was paid, and the card closes.`}</P> : undefined}
        fields={[...(live.length > 1 ? [{ name: 'payment_id', label: 'Payment', kind: 'select' as const, required: true, options: live.map((y) => ({ value: y.id, label: `${dollarsCents(y.cents - y.refunded_cents)} left, ${way(y)}, ${when(y.at)}` })) }] : []), ...(refund.whole ? [] : [{ name: 'amount', label: 'Refund, dollars', kind: 'money' as const, required: true }]), { name: 'reason', label: 'Why', required: true, max: 500 }]} /> : null}
    </View>
  );
}
