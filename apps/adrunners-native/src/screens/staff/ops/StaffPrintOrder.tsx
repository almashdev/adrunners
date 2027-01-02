import { useCallback } from 'react';
import { Linking, View } from 'react-native';
import { go } from '../../../nav';
import { Badge, Button, HeadBadges, P } from '../../../ui';
import { space } from '../../../theme';
import type { RouteProps } from '../../registry';
import { staffApi } from '../session';
import { stop } from '@almash/kit/time';
import { dots, day, when } from '../words';
import { FILES } from './api';
import { ActButton, ActForm, Facts, FileButton, Line, NextStep, OpsPage, Panel, StaffBadge } from './parts';
import { dollarsCents } from './util';

interface Order { id: string; number: string; status: string; run_id: string; area: string; run_date: string; supplier_id: string; supplier: string; supplier_email: string; supplier_phone: string | null; paper: string | null; due_on: string; deliver_to: string | null; note: string | null
  cost_cents: number | null; agreed_at: string | null; printer_note: string | null; tracking: string | null; photo: boolean; late: boolean; total: number; unready: string[]
  lines: Array<{ id: string; booking_id: string; number: string; label: string; spec: string; quantity: number; file_id: string | null }>; bill: { status: string; amount_cents: number; tax_cents: number; due_on: string; paid_on: string | null } | null
  next_step: { title: string; detail: string; what?: 'send' | 'agree' | 'receive' }; steps: Array<{ label: string; at: string | null }> }
interface Printer { id: string; name: string; status: string }

/** /staff/print/[id]: check the order, send it, agree the price, receive the prints. */
export function StaffPrintOrder({ path, params }: RouteProps) {
  const id = params.id ?? '';
  const load = useCallback(async () => {
    const [o, printers] = await Promise.all([staffApi.read<Order | null>('print_order', { id }), staffApi.read<Printer[]>('suppliers')]);
    if (!o.ok) return o;
    if (!o.data) return { ok: false as const, code: 'not_found' as const, error: 'That print order was not found.' };
    return { ok: true as const, data: { o: o.data, printers: printers.ok ? printers.data : [] } };
  }, [id]);
  return (
    <OpsPage path={path.split('?')[0]!} title="Print order" topics={['runs', 'money']} load={load}
      head={({ o }) => ({ eyebrow: 'Print order', title: o.number, lead: `${o.supplier}, for the ${o.area} run of ${day(o.run_date)}`, actions: [{ label: 'Open the run', onPress: () => go(`/staff/runs/${o.run_id}`) }],
        children: <HeadBadges><StaffBadge status={o.status} />{o.late ? <Badge kind="bad">Late</Badge> : null}</HeadBadges> })}>
      {({ o, printers }, reload, me) => {
        const canEdit = me.role !== 'finance', draft = o.status === 'draft', n = o.next_step, act = { name: 'print_order_act', onDone: reload } as const;
        return (
          <View style={{ gap: space.m }}>
            <NextStep title={n.title} detail={n.detail}>
              {canEdit && n.what === 'send' ? (
                <>
                  {o.unready.length ? <P>{`No approved proof for ${o.unready.join(', ')}.`}</P> : null}
                  <ActButton {...act} kind="primary" label={o.unready.length ? 'Send without them' : 'Send to the printer'} p={{ id: o.id, what: 'send', ...(o.unready.length ? { anyway: true } : {}) }} confirm={`${o.supplier} gets an email with a private link.`} />
                </>) : null}
              {canEdit && n.what === 'agree' ? (
                <>
                  <ActButton {...act} kind="primary" label={`Agree ${dollarsCents(o.cost_cents)}`} p={{ id: o.id, what: 'agree', cost_cents: String(o.cost_cents) }} confirm="This makes a bill for an Admin to pay. The printer is told to start." />
                  <ActForm title="Ask for another price or date" action="print_order_act" send="Send the question" extra={{ id: o.id, what: 'ask' }} fields={[{ name: 'note', label: 'What should change', required: true, max: 500 }]} onDone={reload} />
                </>) : null}
              {canEdit && n.what === 'receive' ? <ActButton {...act} kind="primary" label="The prints are here" p={{ id: o.id, what: 'receive' }} confirm="The order closes." /> : null}
            </NextStep>
            <Panel title={`What to print, ${o.total.toLocaleString('en-CA')} ${o.total === 1 ? 'piece' : 'pieces'}`}>
              {o.lines.length === 0 ? <P quiet>No proof is approved yet. Each one shows here when you send the order.</P> : o.lines.map((l) => (
                <View key={l.id} style={{ gap: space.xs, paddingVertical: space.s }}>
                  <Line sub={l.spec || 'Size not set'}>{`${l.label.includes(l.number) ? l.label : `${l.label}, ${l.number}`}: ${l.quantity.toLocaleString('en-CA')}`}</Line>
                  {l.file_id ? <FileButton label="Open the file" path={FILES.artwork(l.file_id)} filename={`${l.number}-artwork`} /> : <P>The file is missing.</P>}
                  {draft && canEdit ? <ActForm title="Change the quantity" action="print_line_set" send="Save" extra={{ id: l.id }} initial={{ quantity: String(l.quantity) }} fields={[{ name: 'quantity', label: `Quantity for ${l.label}`, kind: 'number', required: true }]} onDone={reload} /> : null}
                </View>))}
            </Panel>
            <Panel title="Order details">
              <Facts rows={[['Prints due', day(o.due_on)], ['Delivery address', o.deliver_to], ['Paper and finish', o.paper], ['Note for the printer', o.note], ['Note from the printer', o.printer_note], ['Tracking', o.tracking]]} />
              {draft && canEdit ? <ActForm title="Change the details" action="print_order_save" send="Save the details" extra={{ id: o.id }} initial={{ supplier_id: o.supplier_id, due_on: o.due_on, deliver_to: o.deliver_to ?? '', paper: o.paper ?? '', note: o.note ?? '' }} onDone={reload}
                fields={[{ name: 'supplier_id', label: 'Printer', kind: 'select', required: true, options: printers.filter((s) => s.status === 'active' || s.id === o.supplier_id).map((s) => ({ value: s.id, label: s.name })) }, { name: 'due_on', label: 'Prints due', kind: 'date', required: true },
                  { name: 'deliver_to', label: 'Delivery address', kind: 'textarea', max: 500 }, { name: 'paper', label: 'Paper and finish for the whole order', max: 300 }, { name: 'note', label: 'Note for the printer', kind: 'textarea', max: 2000 }]} /> : null}
              {o.photo ? <FileButton label="Photo of the delivery" path={FILES.printPhoto(o.id)} filename={`${o.number}-delivery.jpg`} /> : null}
            </Panel>
            <Panel title="Cost">
              <P quiet={!o.cost_cents}>{o.cost_cents ? dots(`${dollarsCents(o.cost_cents)} before tax${o.agreed_at ? `, agreed ${stop(when(o.agreed_at))}` : ', not agreed yet.'}`) : 'The printer sends a price.'}</P>
              {o.bill ? <P>{`Bill ${dollarsCents(o.bill.amount_cents + o.bill.tax_cents)} with HST: ${o.bill.status === 'paid' ? `paid ${day(o.bill.paid_on)}` : `to pay by ${day(o.bill.due_on)}`}.`}</P> : null}
              {o.bill && me.role !== 'ops' ? <Button kind="quiet" title="Bills to pay" onPress={() => go('/staff/bills')} /> : null}
            </Panel>
            <Panel title="Progress"><Facts rows={o.steps.map((x) => [x.label, x.at ? when(x.at) : 'Not yet'])} /></Panel>
            <Panel title="Printer">
              <P>{o.supplier}</P>
              <Button kind="quiet" title={o.supplier_email} onPress={() => { Linking.openURL(`mailto:${o.supplier_email}`).catch(() => undefined); }} />
              {o.supplier_phone ? <Button kind="quiet" title={o.supplier_phone} onPress={() => { Linking.openURL(`tel:${o.supplier_phone}`).catch(() => undefined); }} /> : null}
              {canEdit && ['sent', 'accepted', 'printed', 'shipped'].includes(o.status) ? <ActButton {...act} label="Send a new link" p={{ id: o.id, what: 'link' }} confirm="The old link stops working." /> : null}
              {canEdit && !['received', 'cancelled'].includes(o.status) ? <ActForm title="Cancel the order" action="print_order_act" extra={{ id: o.id, what: 'cancel' }} fields={draft ? [] : [{ name: 'note', label: 'Why, for the printer', required: true, max: 500 }]} onDone={reload} /> : null}
            </Panel>
          </View>);
      }}
    </OpsPage>
  );
}
