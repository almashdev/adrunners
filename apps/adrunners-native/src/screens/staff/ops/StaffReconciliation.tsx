import { useCallback } from 'react';
import { View } from 'react-native';
import { go } from '../../../nav';
import { Button, Columns, P, Row } from '../../../ui';
import { space } from '../../../theme';
import type { RouteProps } from '../../registry';
import { staffApi } from '../session';
import { day } from '../words';
import { ActButton, ActForm, Line, OpsPage, Panel } from './parts';
import { ANYWAY, BankBox, TransferFailed, type BankData } from './PayFix';
import { dollarsCents } from './util';

interface Candidate { kind: string; id: string; label: string; on: string; days: number }
interface BankLine { id: string; line_on: string; amount_cents: number; description: string; status: string; match_kind: string | null; note: string | null; candidates: Candidate[]; matched: string | null }
/** `url`: an invoice or a gift card (0196); without one it is a slot */
interface Slot { id: string; number: string; status: string; url?: string }
const at = (b: { id: string; url?: string }) => b.url ?? `/staff/bookings/${b.id}`;
interface Told { id: string; number: string; booking_id: string; url?: string; amount_cents: number; bank_reference: string | null; at: string; cancelled: boolean; owed_cents: number }
interface View0 { bank: BankData; open_lines: number; bank_to: string | null; lines: BankLine[]; etransfers: Told[]
  owing: Array<Slot & { total_cents: number; paid_cents: number; owed_cents: number; run_date: string | null; name?: string; due_on?: string | null }>
  overpaid: Array<Slot & { total_cents: number; paid_cents: number; extra_cents: number }>
  cancelled_kept: Array<{ id: string; number: string; kept_cents: number }>
  unclaimed: Array<{ id: string; reference: string; kind: string; cents: number; on: string }>
  unlinked: number; ledger_on: boolean; not_posted: number; ledger_failed: number
  not_on_bank: Array<{ kind: string; label: string; cents: number; on: string }>
  distributors_owed: { drops_cents: number; books_cents: number } }

/** /staff/reconciliation: bank lines against payments and payouts, and every place money and records disagree. Nothing here moves money. */
export function StaffReconciliation({ path }: RouteProps) {
  const load = useCallback(async () => {
    const [v, bank] = await Promise.all([staffApi.read<Omit<View0, 'bank'>>('reconciliation'), staffApi.read<BankData>('bank_receipts')]);
    return !v.ok ? v : !bank.ok ? bank : { ...v, data: { ...v.data, bank: bank.data } };
  }, []);
  return (
    <OpsPage path={path.split('?')[0]!} title="Reconciliation" topics={['money']} load={load}
      head={(v) => ({ lead: v.bank_to ? `Bank lines pasted up to ${day(v.bank_to)}.` : 'No bank lines pasted yet.', tiles: [{ label: 'Bank lines to match', value: v.open_lines }, { label: 'e-Transfers to check', value: v.etransfers.length, urgent: true }, { label: 'Still owed to us', value: dollarsCents(v.owing.reduce((s, x) => s + x.owed_cents, 0)) }] })}>
      {(v, reload) => {
        const gap = v.distributors_owed.drops_cents - v.distributors_owed.books_cents;
        const owed = v.owing.reduce((s, x) => s + x.owed_cents, 0);
        const none = !v.overpaid.length && !v.cancelled_kept.length && !v.unclaimed.length && !v.not_on_bank.length && !v.unlinked && !(v.ledger_on && v.not_posted) && !v.ledger_failed && !(v.ledger_on && gap !== 0);
        return (
          <Columns gap={space.m}>
            <BankBox data={v.bank} onDone={reload} />
            {v.etransfers.length > 0 ? (
              <Panel title="e-Transfers to check">
                <P quiet>The advertiser says they sent these. Look for the money at the bank first: nothing counts as paid until you confirm it.</P>
                {v.etransfers.map((e) => (
                  <View key={e.id} style={{ gap: space.xs, paddingVertical: space.xs }}>
                    <Button kind="quiet" title={`${e.number}: ${dollarsCents(e.amount_cents)} sent, ${dollarsCents(e.owed_cents)} ${e.cancelled ? 'on the quote. This request is cancelled' : 'owed'}`} onPress={() => go(at({ id: e.booking_id, url: e.url }))} />
                    <P quiet>{`Told us on ${day(e.at)}${e.bank_reference ? `, bank reference ${e.bank_reference}` : ''}.`}</P>
                    {e.cancelled ? null : <ActForm title="It is in the bank" action="etransfer_act" extra={{ id: e.id, what: 'confirm' }} send="Confirm" fields={[{ name: 'amount', label: 'Amount that came in, dollars', required: true, max: 12 }, ANYWAY]} initial={{ amount: (e.amount_cents / 100).toFixed(2) }} onDone={reload} />}
                    {e.cancelled ? null : <TransferFailed extra={{ id: e.id }} onDone={reload} />}
                    <ActForm title="Close without a payment" action="etransfer_act" extra={{ id: e.id, what: 'other' }} fields={[{ name: 'note', label: 'Why it is closed (the advertiser is not told)', required: true, max: 500 }]} onDone={reload} />
                  </View>))}
              </Panel>) : null}
            <Panel title="Paste bank lines">
              <ActForm title="Add the lines" action="bank_lines_add" onDone={reload} fields={[{ name: 'lines', label: 'Bank lines', kind: 'textarea', required: true, max: 100000, hint: 'One line each: date, amount, description' }]} />
            </Panel>
            <Panel title="Bank lines">
              {v.lines.length === 0 ? <P quiet>Paste the bank's lines to start. Each line is matched to a payment, a refund or a payout.</P> : v.lines.map((l) => (
                <View key={l.id} style={{ gap: space.xs, paddingVertical: space.xs }}>
                  <Line sub={l.description}>{`${day(l.line_on)}: ${dollarsCents(l.amount_cents)}`}</Line>
                  {l.status === 'open' ? (
                    <>
                      {l.candidates.length > 0 ? <ActForm title="Match" action="bank_line_act" extra={{ id: l.id, what: 'match' }} send="Match" fields={[{ name: 'pick', label: 'Match to', kind: 'select', required: true, options: l.candidates.map((c) => ({ value: `${c.kind}:${c.id}`, label: `${c.label}, ${day(c.on)}` })) }]} onDone={reload} /> : <P quiet>No payment or payout with this amount within 10 days.</P>}
                      <ActForm title="Card deposit" action="bank_line_act" extra={{ id: l.id, what: 'card_deposit' }} fields={[{ name: 'note', label: 'Which card payout this is', required: true, max: 500 }]} onDone={reload} />
                      <ActForm title="Not platform money" action="bank_line_act" extra={{ id: l.id, what: 'other' }} fields={[{ name: 'note', label: 'What this money is', required: true, max: 500 }]} onDone={reload} />
                    </>
                  ) : (
                    <>
                      <P quiet>{`${l.matched ?? l.match_kind ?? ''}${l.note ? `. ${l.note}` : ''}`}</P>
                      <ActButton label="Reopen" name="bank_line_act" p={{ id: l.id, what: 'reopen' }} onDone={reload} />
                    </>)}
                </View>))}
            </Panel>
            <Panel title="Still owed to us">
              {v.owing.length === 0 ? <P quiet>Every booked slot and every invoice is paid.</P> : (
                <>
                  <P quiet>{`${v.owing.length} ${v.owing.length === 1 ? 'slot or invoice owes' : 'slots and invoices owe'} ${dollarsCents(owed)} in all.`}</P>
                  <View>{v.owing.map((b, i) => <Row key={b.id} last={i === v.owing.length - 1} title={[b.number, b.name].filter(Boolean).join(', ')} trailing={dollarsCents(b.owed_cents)} onPress={() => go(at(b))}
                    detail={`${b.due_on ? `Due ${day(b.due_on)}` : b.run_date ? `Run of ${day(b.run_date)}` : 'No run yet'}. ${b.paid_cents ? `Paid ${dollarsCents(b.paid_cents)} of ${dollarsCents(b.total_cents)}.` : 'Nothing paid yet.'}`} />)}</View>
                </>)}
            </Panel>
            <Panel title="Exceptions">
              {v.overpaid.map((b) => <Button key={`o-${b.id}`} kind="quiet" title={`${b.number} was paid ${dollarsCents(b.extra_cents)} more than its total. Prepare a refund or note why.`} onPress={() => go(at(b))} />)}
              {v.cancelled_kept.map((b) => <Button key={`c-${b.id}`} kind="quiet" title={`${b.number} is cancelled and ${dollarsCents(b.kept_cents)} was kept. Check that the cancellation terms allow it.`} onPress={() => go(`/staff/bookings/${b.id}`)} />)}
              {v.unclaimed.map((p) => <P key={`u-${p.id}`}>{`A ${p.kind === 'manual' ? 'payment taken by hand' : 'card payment'} of ${dollarsCents(p.cents)} on ${day(p.on)} names ${p.reference}, which is not a slot request, an invoice or a gift card.`}</P>)}
              {v.not_on_bank.map((m, k) => <P key={`n-${k}`}>{`${m.label} of ${dollarsCents(Math.abs(m.cents))} on ${day(m.on)} is not on the bank lines yet.`}</P>)}
              {v.unlinked > 0 ? <Button kind="quiet" title={`${v.unlinked} card payments are not linked to a slot request. See Accounting.`} onPress={() => go('/staff/accounting')} /> : null}
              {v.ledger_on && v.not_posted > 0 ? <P>{`${v.not_posted} payments are not in the books yet after an hour.`}</P> : null}
              {v.ledger_failed > 0 ? <Button kind="quiet" title={`${v.ledger_failed} books entries failed. See To do.`} onPress={() => go('/staff/todos')} /> : null}
              {v.ledger_on && gap !== 0 ? <P>{`Confirmed distributor drops come to ${dollarsCents(v.distributors_owed.drops_cents)} but the books owe distributors ${dollarsCents(v.distributors_owed.books_cents)}. The books catch up within a few minutes; if it stays, check the ledger.`}</P> : null}
              {none ? <P quiet>No exceptions. Money and records agree.</P> : null}
            </Panel>
          </Columns>);
      }}
    </OpsPage>
  );
}
