import { useCallback } from 'react';
import { View } from 'react-native';
import { go } from '../../../nav';
import { Button, Columns, Empty, HeadBadges, KV, P } from '../../../ui';
import { space } from '../../../theme';
import type { RouteProps } from '../../registry';
import { staffApi } from '../session';
import { day, when } from '../words';
import { ActButton, ActForm, Facts, OpsPage, Panel } from './parts';
import { InvoiceBadge, InvoiceForm, SideMoney, type Draft, type Person, type SidePay } from './SideParts';
import { dollarsCents } from './util';

interface One extends SidePay, Draft { number: string; token: string; status: string; late: boolean; subtotal_cents: number; tax_cents: number; tax_rate_bp: number; total_cents: number; paid_cents: number; owed_cents: number; sent_at: string | null; reminded_at: string | null; paid_at: string | null; voided_at: string | null; void_reason: string | null; etransfer: { status: string; amount_cents: number } | null; lines: Array<{ label: string; quantity: number; unit_cents: number; cents: number }> }

/** /staff/invoices/[id]: a draft to change and send, or a sent invoice with its money, reminder, copy and void. */
export function StaffInvoice({ path, params }: RouteProps) {
  const id = params.id ?? '';
  const load = useCallback(async () => {
    const r = await staffApi.read<One | null>('invoice', { id });
    if (!r.ok || r.data?.status !== 'draft') return r.ok ? { ...r, data: { i: r.data, people: [] as Person[] } } : r;
    const p = await staffApi.read<{ people: Person[] }>('invoices');
    return { ...r, data: { i: r.data as One | null, people: p.ok ? p.data.people : [] } };
  }, [id]);
  return (
    <OpsPage path={path.split('?')[0]!} title="Invoice" topics={['money']} load={load}
      head={({ i }) => (i ? { eyebrow: `Invoice ${i.number}`, title: i.bill_to, lead: i.status === 'open' ? `${dollarsCents(i.owed_cents)} ${i.paid_cents ? `of ${dollarsCents(i.total_cents)} ` : ''}to pay, due ${day(i.due_on)}` : dollarsCents(i.total_cents), children: <HeadBadges><InvoiceBadge late={i.late} status={i.status} /></HeadBadges> } : {})}>
      {({ i, people }, reload, me) => {
        if (!i) return <Empty title="That invoice was not found" />;
        const draft = i.status === 'draft';
        return (
          <Columns gap={space.m}>
            {draft ? <Panel title="The draft"><InvoiceForm people={people} rate={i.tax_rate_bp} due={i.due_on ?? ''} draft={i} onDone={reload} /></Panel> : (
              <Panel title="The invoice">
                <Facts rows={[['For', i.bill_to], ['Contact', i.contact_name], ['Email', i.email], ['Address', i.address], ['Due', day(i.due_on)], ['Sent', when(i.sent_at)], ['Reminded', when(i.reminded_at)], ['Paid', when(i.paid_at)], ['Void', i.voided_at ? `${when(i.voided_at)}: ${i.void_reason ?? ''}` : null]]} />
                <View>{i.lines.map((l, n) => <KV key={n} k={l.quantity === 1 ? l.label : `${l.label}: ${l.quantity.toLocaleString('en-CA')} at ${dollarsCents(l.unit_cents)}`} v={dollarsCents(l.cents)} />)}
                  <KV k={`HST ${i.tax_rate_bp / 100}%`} v={dollarsCents(i.tax_cents)} /><KV k="Total" v={dollarsCents(i.total_cents)} strong /><KV k="Open" v={dollarsCents(i.owed_cents)} strong last /></View>
                {i.note ? <P>{i.note}</P> : null}
                <Button kind="quiet" title="Page they pay on, with the PDF" onPress={() => go(`/invoice/${i.token}`)} />
              </Panel>)}
            {draft ? <Panel title="Send it"><P>{`${i.email ?? ''} gets the saved draft by email, with the page to pay ${dollarsCents(i.total_cents)}.`}</P><ActButton kind="primary" label={`Send ${i.number}`} name="invoice_act" p={{ id, what: 'send' }} onDone={reload} /></Panel> : (
              <Panel title="Money">
                {i.etransfer?.status === 'waiting' ? <><P>{`They say ${dollarsCents(i.etransfer.amount_cents)} is on its way by e-Transfer.`}</P><Button kind="quiet" title="Answer it on Reconciliation" onPress={() => go('/staff/reconciliation')} /></> : null}
                {!i.payments.length && !i.owed_cents ? <P quiet>No money came in.</P> : null}
                <SideMoney s={i} number={i.number} owed={i.owed_cents} admin={me.role === 'admin'} refund={{ cents: 0, whole: false, what: 'Refund a payment' }} onDone={reload} />
              </Panel>)}
            <Panel title="More">
              {i.status === 'open' ? <ActButton label="Send a reminder" name="invoice_act" p={{ id, what: 'remind' }} confirm={`${i.email ?? ''} gets ${dollarsCents(i.owed_cents)} and the due day by email. Once a day at most.`} onDone={reload} /> : null}
              {draft ? null : <ActButton label="Make a copy to change" name="invoice_act" p={{ id, what: 'copy' }} confirm="A sent invoice stays as it is. The copy is a new draft on top of the list." onDone={reload} />}
              {i.status === 'void' ? null : i.paid_cents > 0 ? <P quiet>There is money on it. Refund it or take the payment back, then void it.</P> : <ActForm title={`Void ${i.number}`} action="invoice_act" extra={{ id, what: 'void' }} fields={[{ name: 'reason', label: draft ? 'Why' : 'Why (they read this)', required: true, max: 300, hint: 'It stays on the list and cannot be paid.' }]} onDone={reload} />}
            </Panel>
          </Columns>);
      }}
    </OpsPage>
  );
}
