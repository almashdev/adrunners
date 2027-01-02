import { PhoneShow } from '../PhoneShow';
import { BookingResults } from './StaffResults';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { go } from '../../../nav';
import { Badge, Button, Columns, HeadBadges, Note, P, Pair, Row, useTheme } from '../../../ui';
import { brandInk, space, type } from '../../../theme';
import type { RouteProps } from '../../registry';
import type { FieldSpec } from '../form';
import { staffApi } from '../session';
import { day, dollars, dots, phoneShown, statusWord, when } from '../words';
import { FILES } from './api';
import { CallFirst, type CallFirstState } from '../sales/CallFirst';
import { FilePicks } from '../../../FilePicks';
import { artworkProblem } from '../../account/util';
import { opsApi } from './native';
import { ActButton, ActForm, EmailForm, Facts, FileButton, Line, NextStep, OpsPage, Panel, Pick, StaffBadge } from './parts';
import { ANYWAY, PutRight, TransferFailed } from './PayFix';
import { centsToDollars, dollarsCents, fileSize, FEE_WORD, METHODS, MOVE_LABEL, opts, pathQuery, PAY_WORD, PROOF_WORD } from './util';

interface Money { word?: string | null; due_cents?: number; quote_cents: number | null; tax_cents: number | null; quote_note: string | null; quote_sent_at: string | null; quote_expires_at: string | null; paid_at: string | null; terms_version: string | null; balance_due_on?: string | null; untold?: boolean; credit_cents?: number; can_reprice?: boolean
  price_changes?: Array<{ at: string; kind: string; reason: string | null; from_cents: number | null; to_cents: number; by: string | null; told: boolean }>
  proof_status: string; proof_note: string | null; refund_limit_cents: number; tax_rate_bp: number
  payments: Array<{ id: string; kind: string; method: string; status: string; amount_cents: number; captured_cents: number; refunded_cents: number; card: string | null; error: string | null; created_at: string; from_bank?: boolean; can_fix?: boolean }>
  held: Array<{ payment_id: string; cents: number; at: string; booked?: boolean; balance?: boolean }>; refunds: Array<{ id: string; by_hand: boolean; at_bank?: boolean; amount_cents: number; reason: string; status: string; asked_by: string | null }>
  tips: { can: boolean; rows: Array<{ id: string; status: string; amount_cents: number; refunded_cents: number; paid_at: string | null; waits: boolean; sales: boolean; payment: { id: string; left_cents: number; can_fix?: boolean } | null; shares: Array<{ name: string; cents: number }> }> }
  base_cents: number | null; bundle_cents: number; late_cents: number; promo_cents: number; reward_cents: number; rewards: { runs: number; bp: number; next_runs: number | null; next_bp: number | null } | null; promo_code: string | null; paid_cents: number; balance_cents: number; terms_document_id: string | null
  campaign: { number: string; slots: Array<{ id: string; number: string; status: string; area: string | null; run_date: string | null }> } | null
  changes: Array<{ id: string; kind: string; what: string; run_date: string | null; note: string | null; status: string; answer: string | null; refund_cents: number | null; new_number: string | null; created_at: string }> }
interface Booking { is_test?: boolean; lead_id?: string | null; advertiser_id?: string | null; referral: { id: string; business_name: string; code: string; fee: { status: string; amount_cents: number } | null } | null; id: string; number: string; status: string; created_at: string; business_name: string | null; contact_name: string | null; email: string | null; phone: string | null
  area: string | null; run_id: string | null; run_date: string | null; slot_type: string; industry_id: string | null; industry: string | null; quantity: number | null; config: Record<string, unknown>; estimate_cents: number | null; artwork_status: string; artwork_note: string | null; landing_page: boolean; message: string | null; next: string[]; no_room: 'full' | 'taken' | null; free_runs: Array<{ id: string; run_date: string; open_slots: number }>
  call_first?: CallFirstState | null; info_ask?: string | null; info_answer?: string | null; decline_reason?: string | null; offer?: { status: string; run_date: string; until: string } | null;
  runs: Array<{ id: string; run_date: string; open_slots: number }>; areas: Array<{ id: string; name: string }>; history: Array<{ at: string; from: string | null; to: string; by: string | null }>; step_fix_no?: string | null; step_fixes?: Array<{ at: string; what: string; from: string; was_at: string; new_at: string | null; reason: string; told: boolean; by: string | null }>; money: Money; notes: Array<{ at: string; body: string; by: string | null }>
  next_step: { title: string; detail: string; label?: string; tab?: string; to?: string; url?: string }; steps: Array<{ id: string; label: string; state: 'done' | 'now' | 'next'; at: string | null }>; suggested: { cents: number; basis: string } | null; quote_missing?: string[] | null
  assignee_staff_id?: string | null; salesperson?: string | null; via_page?: string | null; sellers?: Array<{ id: string; name: string }> }
interface Files { id: string; label: string | null; bytes: number; created_at: string; by: string }

const TELL: FieldSpec = { name: 'tell', label: 'Tell the customer by email', kind: 'switch', hint: 'Off: no email goes out about this change. You can send it later.' };
const REFUND_WORD: Record<string, string> = { waiting: 'waits for an Admin', approved: 'approved, not sent yet', declined: 'declined', done: 'sent', failed: 'the provider refused it' };
const money = (v: number | null | undefined) => dollarsCents(v);

/** /staff/bookings/[id]: one slot request with every action the site page has. */
export function StaffBooking({ path, params }: RouteProps) {
  const id = params.id ?? '';
  const load = useCallback(async () => {
    const [b, industries, files, types] = await Promise.all([staffApi.read<Booking | null>('booking', { id }), staffApi.read<Array<{ id: string; name: string }>>('industries'), staffApi.read<Files[]>('artwork', { id }), opsApi.slotTypes()]);
    if (!b.ok) return b;
    if (!b.data) return { ok: false as const, code: 'not_found' as const, error: 'That slot request was not found.' };
    return { ok: true as const, data: { b: b.data, industries: industries.ok ? industries.data : [], files: files.ok ? files.data : [], slots: types.ok ? types.data.slot_types : [] } };
  }, [id]);
  return (
    <OpsPage path={path.split('?')[0]!} title="Slot request" topics={['bookings', 'runs']} load={load}
      head={({ b }) => ({ eyebrow: 'Slot request', title: b.business_name ?? b.number, lead: [b.business_name ? b.number : null, b.area, b.run_date ? `run of ${day(b.run_date)}` : null].filter(Boolean).join(', '),
        children: <><HeadBadges><StaffBadge status={b.status} />{b.config.tab === 'Distribution' ? <Badge kind="quiet">Brings printed pieces</Badge> : <StaffBadge status={b.artwork_status} />}</HeadBadges><Steps steps={b.steps} /></> })}>
      {({ b, industries, files, slots }, reload, me) => <Body b={b} industries={industries} files={files} slots={slots} reload={reload} role={me.role} start={pathQuery(path, 'tab')} />}
    </OpsPage>
  );
}

const STEP_WHY: FieldSpec[] = [{ name: 'reason', label: 'Why', required: true, max: 500 }, { name: 'tell', label: 'Tell the advertiser by email', kind: 'switch' }];
const TABS = [{ id: 'overview', label: 'Overview' }, { id: 'money', label: 'Quote and payment' }, { id: 'artwork', label: 'Artwork and proof' }, { id: 'run', label: 'Run' }, { id: 'history', label: 'History' }];

/** The six steps from request to delivery: a bar each, and the step it is on in words. */
function Steps({ steps }: { steps: Booking['steps'] }) {
  const at = Math.max(0, steps.findIndex((s) => s.state === 'now')), on = steps.find((s) => s.state === 'now') ?? steps[steps.length - 1];
  return (
    <View accessible accessibilityLabel={`Step ${steps.some((s) => s.state === 'now') ? at + 1 : steps.length} of ${steps.length}: ${on?.label ?? ''}`} style={{ gap: space.xs }}>
      <View style={{ flexDirection: 'row', gap: 4 }}>{steps.map((s) => <View key={s.id} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: s.state === 'next' ? brandInk.lineDark : brandInk.blue }} />)}</View>
      <Text style={{ color: brandInk.onDark2, fontSize: type.small }}>{`${on?.label ?? ''}${on?.at ? `, ${when(on.at)}` : ''}`}</Text>
    </View>
  );
}

/** The email as it would go out with what is typed now. Nothing is sent. */
function QuotePreview({ id, v }: { id: string; v: Record<string, string> }) {
  const [busy, setBusy] = useState(false); const [said, setSaid] = useState<string | null>(null);
  const [mail, setMail] = useState<{ to: string; subject: string; text: string } | null>(null);
  async function show() {
    setBusy(true); setSaid(null); setMail(null);
    const r = await staffApi.read<{ to: string; subject: string; text: string }>('quote_preview', { id, amount: v.amount ?? '', note: v.note ?? '' });
    setBusy(false);
    if (r.ok) setMail(r.data); else setSaid(r.error);
  }
  return (
    <View style={{ gap: space.s }}>
      <Button kind="quiet" title="See the email first" busy={busy} onPress={show} />
      {said ? <Note kind="bad">{said}</Note> : null}
      {mail ? <View style={{ gap: space.s }}><P quiet>Nothing is sent yet. Changed the price or the note? Press the button again.</P><P>{`To: ${mail.to}`}</P><P>{`Subject: ${mail.subject}`}</P><P>{mail.text}</P></View> : null}
    </View>
  );
}

const OFFER_WORD: Record<string, string> = { waiting: 'waits for the advertiser', accepted: 'accepted', declined: 'they keep their date', expired: 'no answer, the slot stays', withdrawn: 'taken back' };

function Body({ b, industries, files, slots, reload, role, start }: { b: Booking; industries: Array<{ id: string; name: string }>; files: Files[]; slots: Array<{ id: string; name: string }>; reload: () => void; role: string; start: string }) {
  const m = b.money, n = b.next_step;
  const [tab, setTab] = useState<string>(TABS.some((t) => t.id === start) ? start : 'overview');
  const finance = role === 'finance', money$ = role === 'finance' || role === 'admin', sales = role === 'admin' || role === 'sales';
  const fixes = b.step_fixes ?? [], canFix = (role === 'admin' || role === 'ops') && ['artwork_ok', 'printed', 'delivered'].includes(b.status) && b.step_fix_no !== undefined;
  const open = !['printed', 'delivered', 'cancelled'].includes(b.status);
  const mail = b.lead_id && sales ? b.lead_id : b.advertiser_id ? `inbox:customer:${b.advertiser_id}` : null;   // as the site: Sales write from the lead
  const left = m.payments.filter((y) => ['charge', 'manual'].includes(y.kind) && y.status === 'succeeded' && y.captured_cents > y.refunded_cents);
  const tips = m.tips.rows.filter((t) => t.status === 'paid');
  const pay: FieldSpec[] = [{ name: 'amount', label: 'Amount received, dollars', kind: 'money', required: true }, { name: 'method', label: 'How', kind: 'select', options: opts(METHODS), required: true }, { name: 'note', label: 'Reference', max: 500 }, ANYWAY];
  return (
    <View style={{ gap: space.m }}>
      <NextStep title={n.title} detail={n.detail}>
        {n.to ? (finance ? null : <ActButton label={n.label ?? 'Next'} name="booking_move" kind="primary" p={{ id: b.id, to: n.to }} confirm={n.detail} onDone={reload} />)
          : n.url ? <Button title={n.label ?? 'Open'} onPress={() => go(n.url!)} /> : n.tab && n.tab !== tab ? <Button title={n.label ?? 'Open'} onPress={() => setTab(n.tab!)} /> : null}
      </NextStep>
      <Pick label="Parts of this request" on={tab} onPick={setTab} items={TABS.map((t) => ({ ...t, dot: n.tab === t.id }))} />
      {tab === 'overview' ? <>
      <Panel title="Details">
        <Facts rows={[['Business', b.business_name], ['Contact', b.contact_name], ['Email', b.email], ['Phone', phoneShown(b.phone)], ['Area', b.area], ['Run', b.run_date ? day(b.run_date) : 'No run yet'], ['Slot', b.slot_type], ['Industry', b.industry],
          ['Doors', b.quantity ? b.quantity.toLocaleString('en-CA') : null], ['Estimate', dollars(b.estimate_cents) || null], ['Landing page add-on', b.landing_page ? 'Yes' : null], ['Sent', when(b.created_at)], ['Test', b.is_test ? 'Yes: it counts nowhere and alerts nobody' : null]]} />
        <PhoneShow phone={b.phone} kind="booking" id={b.id} />
        {finance || !b.email || b.call_first || !mail ? null : <EmailForm to={b.email} id={mail} booking={b.id} subject={`Slot request ${b.number}`} onDone={reload} />}
        {b.message ? <P>{b.message}</P> : null}
      </Panel>
      {b.info_ask ? <Panel title="Question to the advertiser"><P>{b.info_ask}</P><P quiet>{b.info_answer ? `Their answer: ${b.info_answer}` : 'No answer yet.'}</P></Panel> : null}
      {b.decline_reason ? <Panel title="Why it was declined"><P>{b.decline_reason}</P></Panel> : null}
      {!finance && ['requested', 'quoted'].includes(b.status) ? (
        <Panel title="Ask or decline">
          {b.email && b.call_first ? <><P>{b.call_first.words}</P><Button kind="quiet" title="Open Quote and payment" onPress={() => setTab('money')} /></> : null}
          {b.email && !b.call_first ? <ActForm title="Ask for more information" send="Send the question" action="booking_info_ask" extra={{ id: b.id }} fields={[{ name: 'note', label: 'What you need to know', kind: 'textarea', required: true, max: 1000 }]} onDone={reload} /> : null}
          {!m.paid_at && !m.paid_cents ? <ActForm title={b.status === 'quoted' ? 'Withdraw the quote' : 'Decline the request'} send={b.status === 'quoted' ? 'Withdraw and tell them' : 'Decline and tell them'} action="booking_decline" extra={{ id: b.id }} fields={[{ name: 'reason', label: 'The reason (the advertiser reads this)', kind: 'textarea', required: true, max: 1000 }]} onDone={reload} /> : null}
        </Panel>) : null}
      {role === 'admin' && (b.is_test || ['requested', 'quoted', 'cancelled'].includes(b.status)) ? <Panel title="A test of our own"><P quiet>{b.is_test ? 'It counts nowhere and alerts nobody.' : 'For a request you made yourself. It leaves every count, alert and report. A paid one cannot be a test.'}</P><ActButton label={b.is_test ? 'This is real: count it again' : 'Mark as a test'} name="test_mark" p={{ kind: 'booking', id: b.id, on: String(!b.is_test) }} onDone={reload} /></Panel> : null}
      {finance ? null : <Panel title="Change the status">
        {b.next.length === 0 ? <P quiet>This slot booking is finished.</P> : b.next.map((to) => to === 'booked' && !m.paid_at && m.paid_cents > 0 && m.balance_cents > 0 ? (
          <ActForm key={to} title={MOVE_LABEL[to] ?? to} action="booking_move" extra={{ id: b.id, to }} initial={{ rest_owed: 'false' }} fields={[{ name: 'rest_owed', label: `The rest, ${money(m.balance_cents)}, is still to be paid. Leave this off when it came another way.`, kind: 'switch' }]} onDone={reload} />
        ) : <ActButton key={to} name="booking_move" p={{ id: b.id, to }} label={MOVE_LABEL[to] ?? to} confirm={to === 'cancelled' ? 'Cancel this slot booking.' : undefined} onDone={reload} />)}
      </Panel>}
      {role === 'admin' && b.sellers ? (
        <Panel title="Salesperson">
          <ActForm title="Save the salesperson" action="booking_set" extra={{ id: b.id }} initial={{ assignee_staff_id: b.assignee_staff_id ?? '' }}
            fields={[{ name: 'assignee_staff_id', label: 'Who sold this slot', kind: 'select', options: b.sellers.map((s) => ({ value: s.id, label: s.name })), hint: 'Their half of a tip goes to this person.' }]} onDone={reload} />
        </Panel>) : b.salesperson ? <Panel title="Salesperson"><P quiet>{b.salesperson}</P></Panel> : null}
      {b.via_page ? <Panel title="Came through a staff page"><P quiet>{`This advertiser opened /p/${b.via_page} before asking.`}</P></Panel> : null}
      <Panel title="Notes">
        <ActForm title="Add note" action="booking_note" extra={{ id: b.id }} fields={[{ name: 'note', label: 'Note', kind: 'textarea', required: true, max: 2000, hint: 'What was said, what is next' }]} onDone={reload} />
        {b.notes.map((n, i) => <Line key={i} sub={`${n.by ?? 'Staff'}, ${when(n.at)}`}>{n.body}</Line>)}
      </Panel>
      </> : null}
      {tab === 'money' ? <>
      {(b.referral || sales) ? (
        <Panel title="Referral partner">
          {b.referral ? <P>{`Credited to ${b.referral.business_name} (${b.referral.code})${b.referral.fee ? `. Fee ${dollarsCents(b.referral.fee.amount_cents)}, ${FEE_WORD[b.referral.fee.status] ?? b.referral.fee.status}.` : '.'}`}</P> : <P quiet>No referral partner. Add one when a partner sent this advertiser.</P>}
          {b.referral && role !== 'ops' ? <Button kind="quiet" title="Open the partner" onPress={() => go(`/staff/referral-partners/${b.referral!.id}`)} /> : null}
          {sales && b.status !== 'cancelled' ? <ActForm title={b.referral ? 'Change the partner' : 'Credit a partner'} action="referral_booking_credit" extra={{ id: b.id }} initial={{ code: b.referral?.code ?? '' }} fields={[{ name: 'code', label: 'Partner code (empty takes the credit off)', max: 12 }]} onDone={reload} /> : null}
        </Panel>) : null}
      {['requested', 'quoted'].includes(b.status) && !finance ? (
        <Panel title="Quote">
          {m.quote_cents ? <P quiet>{`Sent ${when(m.quote_sent_at)}: ${money(m.quote_cents)} plus HST ${money(m.tax_cents)}${m.quote_expires_at ? `, pay by ${day(m.quote_expires_at)}` : ''}.${m.base_cents && m.base_cents !== m.quote_cents ? ` Your price ${money(m.base_cents)}${m.bundle_cents ? `, bundle saving ${money(m.bundle_cents)}` : ''}${m.late_cents ? `, late booking ${money(m.late_cents)}` : ''}${m.reward_cents ? `, repeat advertiser saving ${money(m.reward_cents)}` : ''}${m.promo_cents ? `, code ${m.promo_code} ${money(m.promo_cents)}` : ''}.` : ''}`}</P> : null}
          {m.rewards?.bp ? <P quiet>{`Repeat advertiser: ${m.rewards.runs} paid slots in 12 months, so ${m.rewards.bp / 100} percent comes off this quote by itself. Type your full price.`}</P> : null}
          {b.suggested ? <P quiet>{`Rate card today: ${dollarsCents(b.suggested.cents)} for ${b.suggested.basis}.${b.estimate_cents !== null && b.estimate_cents !== b.suggested.cents ? ` The price on the request is ${dollarsCents(b.estimate_cents)}.` : ''}`}</P> : null}
          {b.call_first ? <CallFirst s={b.call_first} onDone={reload} /> : null}
          {b.quote_missing ? b.quote_missing.length ? <Note kind="warn">{`Before you send it: ${b.quote_missing.join(' ')}`}</Note> : <P quiet>Everything the quote needs is here.</P> : null}
          <ActForm open before={(v) => <QuotePreview id={b.id} v={v} />} title={m.quote_cents ? 'Send a new quote' : 'Send the quote'} action="booking_quote" extra={{ id: b.id }} initial={{ amount: m.quote_cents ? centsToDollars(m.base_cents ?? m.quote_cents) : centsToDollars(b.estimate_cents ?? b.suggested?.cents), note: m.quote_note ?? '', tell: 'true' }}
            fields={[{ name: 'amount', label: 'Price before HST, dollars', kind: 'money', required: true }, { name: 'note', label: 'Note for the advertiser', kind: 'textarea', max: 1000 }, ...(b.status === 'quoted' ? [TELL] : [])]} onDone={reload} />
          <P quiet>{`The bundle saving, the repeat advertiser saving or a promo code (the larger one) and the late-booking extra are worked out from the settings, then HST at ${m.tax_rate_bp / 100} percent is added. The advertiser gets an email with a link to sign the terms, pay and book.`}</P>
        </Panel>) : null}
      {m.can_reprice && !finance ? (
        <Panel title="Change the price">
          <P quiet>For more doors, an add-on or a mistake. A higher price asks the advertiser for the difference. A lower price prepares one refund, and an Admin who did not change the price approves it.</P>
          <ActForm title="Save the new price" action="booking_price" extra={{ id: b.id }} initial={{ amount: centsToDollars(m.base_cents ?? m.quote_cents ?? 0), tell: 'true' }}
            fields={[{ name: 'amount', label: 'Slot price before HST, dollars', kind: 'money', required: true }, { name: 'reason', label: 'What changed (the advertiser reads this)', required: true, max: 500 }, TELL]} onDone={reload} />
        </Panel>) : null}
      {(m.price_changes?.length ?? 0) > 1 || m.untold ? (
        <Panel title="Price history">
          {m.price_changes?.map((x, i) => <Line key={i} sub={`${when(x.at)}${x.by ? `, by ${x.by}` : ''}. ${x.told ? 'Emailed' : 'Not emailed'}`}>{`${x.from_cents ? `${money(x.from_cents)} to ` : ''}${money(x.to_cents)} with HST${x.reason ? `: ${x.reason}` : ''}`}</Line>)}
          {m.untold && !finance ? <ActButton label="Email it now" name="booking_tell" p={{ id: b.id }} confirm="The advertiser gets one email with the price as it is now." onDone={reload} /> : null}
        </Panel>) : null}
      <Panel title="Payment">
        {m.held.map((h) => <Note key={h.payment_id} kind="warn">{`${money(h.cents)} came in ${when(h.at)} on a payment link that was already closed. ${h.booked ? `The slot is booked with other money, so this goes back. ${money$ ? 'Refund it below.' : 'Finance sends it back.'}` : h.balance ? `A part of the slot is still to pay. ${money$ ? 'Count it toward what is left to pay, or refund it below.' : 'Finance counts it toward the slot or sends it back.'}` : `The slot is not booked. ${money$ ? 'Book the slot with it when it is paid in full, or refund it below.' : 'Finance books the slot with it or sends it back.'}`}`}</Note>)}
        {m.held.some((h) => !h.booked) && money$ ? <ActButton label={m.held.some((h) => h.balance && !h.booked) ? 'Count it toward the slot' : 'Book the slot with this money'} name="held_payment_book" p={{ id: b.id }} confirm={m.held.some((h) => h.balance && !h.booked) ? 'It pays what is left on the slot and the advertiser gets the receipt.' : 'The slot is booked and the advertiser gets the receipt.'} onDone={reload} /> : null}
        <P quiet={!m.paid_at}>{m.paid_at && m.word === 'Waiting for payment' ? 'The slot is booked and its payment was taken back.' : m.paid_at ? dots(`Paid ${when(m.paid_at)}${m.terms_version ? `, terms ${m.terms_version} signed` : ''}.`) : m.paid_cents > 0 ? `Paid so far ${money(m.paid_cents)}, ${m.balance_due_on || ['requested', 'quoted'].includes(b.status) ? 'left to pay' : 'not on record'} ${money(m.balance_cents)}.` : 'Not paid yet.'}</P>
        {m.paid_at && m.balance_cents > 0 ? <P>{`Left to pay: ${money(m.balance_cents)}${m.balance_due_on ? `, by ${day(m.balance_due_on)}` : ''}.`}</P> : null}
        {m.credit_cents ? <P>{`${money(m.credit_cents)} goes back to the advertiser when an Admin approves it under Approvals.`}</P> : null}
        {m.reward_cents ? <P quiet>{`Repeat advertiser saving ${money(m.reward_cents)}, taken off before HST.`}</P> : null}
        {m.terms_document_id ? <FileButton label="Signed advertising terms (PDF)" path={FILES.document(m.terms_document_id)} filename="advertising-terms.pdf" /> : null}
        {m.payments.map((y) => <View key={y.id}><Line sub={`${when(y.created_at)}${y.from_bank ? ', from its bank email' : ''}${y.error ? `: ${y.error}` : ''}`}>{`${money(y.amount_cents)}, ${PAY_WORD[y.status] ?? y.status}${y.card ? `, ${y.card}` : ''}${y.refunded_cents ? `, refunded ${money(y.refunded_cents)}` : ''}`}</Line>{y.can_fix && money$ ? <PutRight pay={y} onDone={reload} /> : null}</View>)}
        {m.refunds.map((a) => <P key={a.id} quiet>{`Refund ${money(a.amount_cents)}: ${a.at_bank && a.status === 'approved' ? 'Sent, waiting for the bank' : REFUND_WORD[a.status] ?? a.status}, asked by ${a.asked_by ?? 'staff'} (${a.reason})`}</P>)}
        {money$ ? m.refunds.filter((a) => !a.by_hand && !a.at_bank && a.status === 'approved').map((a) => <ActButton key={a.id} label={`Try the refund of ${money(a.amount_cents)} again`} name="refund_retry" p={{ id: a.id }} confirm="The payment provider did not confirm it. It is never made twice." onDone={reload} />) : null}
        {role === 'admin' ? m.refunds.filter((a) => a.by_hand && a.status === 'approved').map((a) => <ActForm key={a.id} title={`Record ${money(a.amount_cents)} as sent back`} action="refund_sent" extra={{ id: a.id }} send="Record it as sent" fields={[{ name: 'method', label: 'How it was sent', kind: 'select', options: opts(METHODS), required: true }, { name: 'reference', label: 'Reference', max: 120 }]} onDone={reload} />) : null}
        {money$ && left.length > 0 ? (
          <>
            <ActForm title="Refund" action="refund_ask" extra={{ id: b.id, ...(left.length === 1 ? { payment_id: left[0]!.id } : {}) }} fields={[...(left.length > 1 ? [{ name: 'payment_id', label: 'Payment', kind: 'select' as const, required: true, options: left.map((y) => ({ value: y.id, label: `${money(y.captured_cents - y.refunded_cents)} left, ${y.kind === 'manual' ? 'paid by hand' : y.card ?? 'card'}, ${when(y.created_at)}` })) }] : []), { name: 'amount', label: 'Refund, dollars', kind: 'money', required: true }, { name: 'reason', label: 'Why', required: true, max: 500 }]} onDone={reload} />
            <P quiet>{`Up to ${money(m.refund_limit_cents)} needs no approval. Above that, another Admin approves it under Approvals. A card refund goes at once; money paid by hand is sent back by an Admin and recorded here.`}</P>
          </>) : null}
        {money$ && m.quote_cents && m.balance_cents > 0 && b.status !== 'cancelled' ? (
          <>
            <ActForm title="Record the payment" action="payment_manual" extra={{ id: b.id }} initial={{ amount: centsToDollars(m.balance_cents), method: 'etransfer' }} fields={pay} onDone={reload} />
            <P quiet>Paid in full books the slot and emails the receipt. A part payment is acknowledged and the rest stays open.</P>
            {(m.due_cents ?? 0) > 0 && b.status !== 'requested' ? <TransferFailed extra={{ booking: b.id }} onDone={reload} /> : null}
          </>) : null}
      </Panel>
      {tips.length || (m.tips.can && money$) ? (
        <Panel title="Tips">
          {tips.map((t) => (
            <View key={t.id} style={{ gap: space.xs }}>
              <Line sub={`${t.paid_at ? day(t.paid_at) : ''}${t.shares.length ? `: ${t.shares.map((s) => `${s.name} ${money(s.cents)}`).join(', ')}` : ''}`}>{`${money(t.amount_cents)}${t.refunded_cents ? `, refunded ${money(t.refunded_cents)}` : ''}`}</Line>
              {t.waits ? <P quiet>The distributor's share waits until Operations confirms who delivered this run.</P> : null}
              {t.waits && t.sales && money$ ? <ActButton label="No distributor: all to the salesperson" name="tip_no_distributor" p={{ id: t.id }} confirm="The whole tip goes to the salesperson." onDone={reload} /> : null}
              {money$ && t.payment?.can_fix ? <PutRight tip pay={{ id: t.payment.id, amount_cents: t.payment.left_cents }} onDone={reload} /> : null}
              {money$ && t.payment ? <ActForm title="Refund this tip" action="refund_ask" extra={{ id: b.id, tip_id: t.id, payment_id: t.payment.id }} fields={[{ name: 'amount', label: 'Refund, dollars', kind: 'money', required: true }, { name: 'reason', label: 'Why', required: true, max: 500 }]} onDone={reload} /> : null}
            </View>))}
          {m.tips.can && money$ ? <ActForm title="Record a tip paid by hand" action="tip_manual" extra={{ id: b.id }} initial={{ method: 'etransfer' }} fields={pay} onDone={reload} /> : null}
        </Panel>) : null}
      </> : null}
      {tab === 'run' ? <>
      {(m.changes.length > 0 || m.campaign) ? (
        <Panel title="Changes and campaign">
          {m.changes.map((c) => (
            <View key={c.id} style={{ gap: space.xs }}>
              <Line sub={`${when(c.created_at)}${c.refund_cents !== null ? `, refund by tier ${money(c.refund_cents)}` : ''}${c.status !== 'waiting' ? `, ${c.status}${c.answer ? `: ${c.answer}` : ''}` : ''}${c.new_number ? `, became ${c.new_number}` : ''}`}>{`${c.what}${c.run_date ? `, ${day(c.run_date)}` : ''}${c.note ? `. ${c.note}` : ''}`}</Line>
              {c.status === 'waiting' && !finance ? (
                <>
                  {c.kind === 'new_quote' ? <P quiet>Send the new quote under Quote and payment. It answers this by itself.</P> : <ActForm title={c.kind === 'cancel' ? 'Approve the cancellation' : c.kind === 'extra_run' ? 'Approve and send the quote' : 'Approve'} action="change_decide" extra={{ id: c.id, approve: 'true' }}
                    initial={{ amount: m.base_cents ? centsToDollars(m.base_cents) : '', refund: centsToDollars(c.refund_cents ?? 0) }}
                    fields={[...(c.kind === 'extra_run' ? [{ name: 'amount', label: 'Price of the extra run before HST, dollars', kind: 'money' as const }] : []), ...(c.kind === 'cancel' ? [{ name: 'refund', label: 'Refund, dollars', kind: 'money' as const }] : []), { name: 'answer', label: 'Note for the advertiser (optional)', max: 1000 }]} onDone={reload} />}
                  <ActForm title="Decline" action="change_decide" extra={{ id: c.id, approve: 'false' }} fields={[{ name: 'answer', label: 'Reason for the advertiser', required: true, max: 1000 }]} onDone={reload} />
                </>) : null}
            </View>))}
          {m.campaign ? (
            <View>
              <Line>{`Campaign ${m.campaign.number}`}</Line>
              {m.campaign.slots.map((x) => x.id === b.id ? <Row key={x.id} title={`${x.number} (this one)`} /> : <Row key={x.id} title={x.number} detail={[x.area, x.run_date ? day(x.run_date) : null].filter(Boolean).join(', ')} badge={<StaffBadge status={x.status} />} onPress={() => go(`/staff/bookings/${x.id}`)} />)}
            </View>) : null}
        </Panel>) : null}
      {b.offer || (!finance && ['booked', 'artwork_ok'].includes(b.status) && b.runs.some((r) => r.id !== b.run_id)) ? (
        <Panel title="Propose another run date">
          {b.offer ? <P>{`${day(b.offer.run_date)}: ${OFFER_WORD[b.offer.status] ?? b.offer.status}.`}</P> : null}
          {finance ? null : b.offer?.status === 'waiting' ? <ActButton label="Take it back" name="change_offer_withdraw" p={{ id: b.id }} onDone={reload} />
            : ['booked', 'artwork_ok'].includes(b.status) ? <ActForm title="Propose a new run date" send="Ask the advertiser" action="change_offer" extra={{ id: b.id }} onDone={reload}
              fields={[{ name: 'run_id', label: 'New run date', kind: 'select', required: true, options: b.runs.filter((r) => r.id !== b.run_id).map((r) => ({ value: r.id, label: `${day(r.run_date)} (${r.open_slots} open)` })) }, { name: 'note', label: 'Why (the advertiser reads this)', max: 1000 }]} /> : null}
        </Panel>) : null}
      {!finance && b.status !== 'cancelled' ? (
        <Panel title="Add to the campaign">
          <ActForm title="Add a slot to the campaign" action="booking_copy" extra={{ id: b.id }} fields={[{ name: 'area_id', label: 'Area (empty: same area)', kind: 'select', options: b.areas.map((a) => ({ value: a.id, label: a.name })) }, { name: 'slot_type', label: 'Slot (empty: same slot type)', kind: 'select', options: slots.map((t) => ({ value: t.id, label: t.name })) }]} onDone={reload} />
          <P quiet>The new slot is a request in the same campaign: pick its run and send its quote. More slots in a campaign raise the bundle saving on unpaid quotes.</P>
        </Panel>) : null}
      <Panel title="Run and industry">
        {b.no_room ? (
          <>
            <Note kind="warn">{`${b.no_room === 'full' ? 'This run is full.' : `${b.industry ?? 'This industry'} is taken on this run.`} ${b.free_runs.length ? 'The nearest available dates:' : 'No other planned run of this area has room for them. Add a run, or offer another area.'}`}</Note>
            {finance ? null : b.free_runs.map((f) => <ActButton key={f.id} label={`${day(f.run_date)}, ${f.open_slots} open`} name="booking_set" p={{ id: b.id, run_id: f.id }} onDone={reload} />)}
          </>) : null}
        {finance ? <P>{[b.run_date ? day(b.run_date) : 'No run yet', b.industry].filter(Boolean).join(', ')}</P> : <ActForm title="Save run and industry" action="booking_set" extra={{ id: b.id }} initial={{ run_id: b.run_id ?? '', industry_id: b.industry_id ?? '', estimate_cents: b.estimate_cents === null ? '' : centsToDollars(b.estimate_cents), tell: 'true' }}
          fields={[{ name: 'run_id', label: 'Run', kind: 'select', options: [...b.runs.map((r) => ({ value: r.id, label: `${day(r.run_date)} (${r.open_slots} open)` })), ...(b.run_id && !b.runs.some((r) => r.id === b.run_id) ? [{ value: b.run_id, label: day(b.run_date) }] : [])] },
            { name: 'industry_id', label: 'Industry', kind: 'select', options: industries.map((i) => ({ value: i.id, label: i.name })) }, { name: 'estimate_cents', label: 'Price, dollars', kind: 'money' }, ...(b.status === 'quoted' && m.quote_cents ? [TELL] : [])]} onDone={reload} />}
      </Panel>
      </> : null}
      {tab === 'artwork' ? (
      <Panel title="Artwork">
        {b.artwork_status === 'approved' ? <P quiet>Artwork is approved.</P> : finance ? <P quiet>{b.artwork_status === 'missing' ? 'We wait for the artwork.' : 'The artwork is here.'}</P> : (
          <ActForm title={b.artwork_status === 'missing' ? 'Mark artwork as received' : 'Mark artwork as missing'} action="booking_set" extra={{ id: b.id, artwork_status: b.artwork_status === 'missing' ? 'received' : 'missing' }}
            initial={{ artwork_note: b.artwork_note ?? '' }} fields={[{ name: 'artwork_note', label: 'Where the file is', max: 500, hint: 'For example: emailed on Nov 13' }]} onDone={reload} />)}
        {files.map((f) => <View key={f.id}><FileButton label={f.label || 'Artwork file'} path={FILES.artwork(f.id)} filename={f.label || `artwork-${f.id.slice(0, 8)}`} /><P quiet>{[fileSize(f.bytes), f.by, when(f.created_at)].filter(Boolean).join(', ')}</P></View>)}
        {!finance && open ? (
          <View style={{ gap: space.s }}>
            <P quiet>Upload files: PNG, JPEG or PDF, up to 25 MB each. Choose several at once.</P>
            <FilePicks group={`artwork:${b.id}`} sender="staffArtwork" args={{ booking_id: b.id }} mb={25} most={10} check={(t, size) => artworkProblem(t, size, 25)} done="Uploaded." onDone={reload} />
          </View>) : null}
        <P>{`Proof: ${PROOF_WORD[m.proof_status] ?? m.proof_status}`}</P>
        {m.proof_note ? <P quiet>{m.proof_note}</P> : null}
        {!finance && b.artwork_status !== 'missing' && m.proof_status !== 'approved' && open ? (
          <>
            <ActForm title={m.proof_status === 'none' ? 'Send the proof' : 'Send a new proof'} action="proof_send" extra={{ id: b.id }} fields={[{ name: 'note', label: 'Note with the proof', max: 1000, hint: 'For example: logo on the front, offer on the back' }]} onDone={reload} />
            <P quiet>Upload the proof file above first. The advertiser downloads it from their account and approves it.</P>
          </>) : null}
      </Panel>
      ) : null}
      {tab === 'run' ? <BookingResults id={b.id} role={role} /> : null}
      {tab === 'history' ? (
      <Panel title="History">
        {b.history.map((h, i) => <P key={i} quiet>{`${when(h.at)}: ${statusWord(h.from ?? '')} to ${statusWord(h.to)}${h.by ? `, by ${h.by}` : ''}`}</P>)}
        <P quiet>{`${when(b.created_at)}: request sent from the website`}</P>
      </Panel>) : null}
      {tab === 'history' && (fixes.length || canFix) ? (
      <Panel title="Put the last step right">
        {canFix && b.step_fix_no ? <P quiet>{b.step_fix_no}</P> : null}
        {canFix && !b.step_fix_no ? <>
          <ActForm title={`Undo: ${statusWord(b.status)}`} action="booking_step_fix" extra={{ id: b.id, what: 'undo', step: b.status }} initial={{ tell: 'false' }} onDone={reload} fields={STEP_WHY} />
          <ActForm title="Save the real day" action="booking_step_fix" extra={{ id: b.id, what: 'date', step: b.status }} initial={{ tell: 'false' }} onDone={reload} fields={[{ name: 'on', label: `${statusWord(b.status)} on`, kind: 'date', required: true }, ...STEP_WHY]} />
        </> : null}
        {fixes.map((f) => <P key={f.at} quiet>{`${when(f.at)}: ${f.what === 'undo' ? `${statusWord(f.from)} undone` : `${statusWord(f.from)} put on ${when(f.new_at ?? '')}`}${f.by ? `, by ${f.by}` : ''}. ${f.reason.replace(/\.$/, '')}. ${f.told ? 'The advertiser was told.' : 'Nobody was told.'}`}</P>)}
      </Panel>) : null}
    </View>
  );
}
