import { View } from 'react-native';
import { go } from '../../../nav';
import { Button, P } from '../../../ui';
import { space } from '../../../theme';
import type { FieldSpec } from '../form';
import { when } from '../words';
import { ActButton, ActForm, Line, Panel } from './parts';
import { dollarsCents } from './util';

// The bank's e-Transfer emails and a payment put right (0184): the site's Reconciliation box and "Put it right" form.
export const ANYWAY: FieldSpec = { name: 'anyway', label: 'Record it anyway', kind: 'switch' };
export interface FixPay { id: string; amount_cents: number; from_bank?: boolean; can_fix?: boolean }

/** No money moves and nothing is deleted. A tip is only taken back. */
export function PutRight({ pay, tip = false, onDone }: { pay: FixPay; tip?: boolean; onDone: () => void }) {
  const why: FieldSpec = { name: 'reason', label: 'Why (the advertiser does not read this)', required: true, max: 300 };
  return <ActForm title={`${tip ? 'Take the tip back' : 'Put it right'}: ${dollarsCents(pay.amount_cents)}`} action="payment_fix" extra={{ payment_id: pay.id, ...(tip ? { do: 'take_back' } : {}) }} send={tip ? 'Take it back' : 'Put it right'} onDone={onDone} fields={tip ? [why] : [
    { name: 'do', label: 'What to do', kind: 'select', required: true, hint: 'No money moves. The payment stays in the history and the advertiser gets one email.', options: [{ value: 'take_back', label: 'Take it back: the money did not come in' }, { value: 'move', label: 'Move it to another slot' }, ...(pay.from_bank ? [] : [{ value: 'amount', label: 'Change the amount' }])] },
    { name: 'to', label: 'Slot it belongs to (only to move it)', max: 40 },
    ...(pay.from_bank ? [] : [{ name: 'amount', label: 'Right amount, dollars (only to change it)', kind: 'money' } as FieldSpec]), why]} />;
}

/** The advertiser reads the reason, with what is still to pay. */
export const TransferFailed = ({ extra, onDone }: { extra: Record<string, string>; onDone: () => void }) => (
  <ActForm title="The e-Transfer did not work" action="etransfer_act" extra={{ ...extra, what: 'not_found' }} send="Tell the advertiser" onDone={onDone} fields={[{ name: 'reason', label: 'What went wrong (the advertiser reads this)', required: true, max: 300 }]} />);

export interface BankData { by_itself: boolean; owner: boolean
  waiting: Array<{ id: string; amount_cents: number; sender: string | null; memo: string | null; bank_reference: string | null; at: string; verified: boolean; why: string | null; item: string | null; number: string | null; url: string | null; hand?: Array<{ payment: string; number: string; on: string }> }>
  open: Array<{ item: string; number: string; name: string | null; owed_cents: number }>
  settled: Array<{ id: string; amount_cents: number; sender: string | null; status: string; how: string | null; note: string | null; extra_cents: number; at: string }> }

export function BankBox({ data, onDone }: { data: BankData; onDone: () => void }) {
  const open = data.open.map((o) => ({ value: o.item, label: [o.number, o.name, `${dollarsCents(o.owed_cents)} owed`].filter(Boolean).join(', ') }));
  return (
    <Panel title="e-Transfers from the bank">
      <P quiet>{data.by_itself ? 'Proven e-Transfers are recorded by themselves. You get a To do only when one cannot be placed.' : 'Every e-Transfer waits for a person.'}</P>
      {data.owner ? <ActButton label={data.by_itself ? 'Stop recording by itself' : 'Record proven ones by itself'} name="bank_receipt_switch" p={{ on: data.by_itself ? '' : 'on' }} onDone={onDone} /> : null}
      {data.waiting.length === 0 ? <P quiet>No e-Transfer waits.</P> : data.waiting.map((r) => (
        <View key={r.id} style={{ gap: space.xs, paddingVertical: space.xs }}>
          <Line sub={[when(r.at), r.memo ? `Message: ${r.memo}` : 'No message', r.bank_reference].filter(Boolean).join(', ')}>{`${dollarsCents(r.amount_cents)}${r.sender ? ` from ${r.sender}` : ''}`}</Line>
          {r.why ? <P quiet>{`${r.why}${r.verified ? '' : ' Check the bank account first.'}`}</P> : null}
          <ActForm title={`Record ${dollarsCents(r.amount_cents)}`} action="bank_receipt_settle" extra={{ id: r.id, do: 'record' }} initial={{ item: r.item ?? '' }} send="Record it" onDone={onDone} fields={[{ name: 'item', label: 'What it pays', kind: 'select', required: true, options: open }, ...(r.hand?.length ? [ANYWAY] : [])]} />
          {(r.hand ?? []).map((h) => <ActButton key={h.payment} label={`It is the payment on ${h.number} already`} name="bank_receipt_settle" p={{ id: r.id, do: 'link', payment: h.payment }} onDone={onDone} />)}
          {r.url ? <Button kind="quiet" title={`Open ${r.number}`} onPress={() => go(r.url!)} /> : null}
          <ActForm title="Close it without recording" action="bank_receipt_settle" extra={{ id: r.id, do: 'ignore' }} send="Close" onDone={onDone} fields={[{ name: 'note', label: 'Why', required: true, max: 500 }]} />
        </View>))}
      {data.settled.slice(0, 10).map((r) => <Line key={r.id} sub={[when(r.at), r.extra_cents ? `${dollarsCents(r.extra_cents)} more than was owed` : '', r.note].filter(Boolean).join(', ')}>{`${dollarsCents(r.amount_cents)}${r.sender ? ` from ${r.sender}` : ''}: ${r.status === 'recorded' ? `recorded, ${r.how}` : 'closed'}`}</Line>)}
    </Panel>
  );
}
