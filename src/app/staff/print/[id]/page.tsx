import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Act } from '@/features/staff/Act'
import { sinput } from '@/features/staff/styles'
import { Live } from '@/features/staff/Live'
import { NotForRole } from '@/features/staff/NotForRole'
import { orderNext, orderSteps, type PrintOrder } from '@/features/staff/print-view'
import { Badge, day, Panel, Table, td, when } from '@/features/staff/ui'
import { lineSpec } from '@/features/print/copy'
import { dollarsCents } from '@/lib/money'
import { door, requireStaff } from '@/server/staff'

const lbl = 'mb-1 block text-xs font-semibold text-mid'
const link = 'font-semibold text-brand-dark underline underline-offset-2'

export default async function PrintOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const staff = await requireStaff(`/staff/print/${id}`)
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()
  if (staff.role === 'sales') return <NotForRole title="Print order" who="Operations and Finance" />
  const o = await door<PrintOrder | null>(staff, 'staff_read', 'print_order', { id })
  if (!o) notFound()
  const canEdit = staff.role !== 'finance', draft = o.status === 'draft', next = orderNext(o)
  const printers = draft && canEdit ? (await door<Array<{ id: string; name: string; status: string }>>(staff, 'staff_read', 'suppliers')).filter((s) => s.status === 'active' || s.id === o.supplier_id) : []
  return (
    <>
      <Live topics={['runs', 'money']} />
      <p className="mb-2 text-sm"><Link href="/staff/print" className="text-brand-dark underline underline-offset-2">All print orders</Link></p>
      <h1 className="font-display text-2xl font-extrabold tracking-tight text-black">Print order {o.number}</h1>
      <p className="mb-4 mt-1 flex flex-wrap items-center gap-2 text-sm text-mid"><Badge status={o.status} />{o.late && <strong className="text-red-700">Late</strong>}<span>{o.supplier}, for the <Link href={`/staff/runs/${o.run_id}`} className={link}>{o.area} run of {day(o.run_date)}</Link></span></p>
      <section aria-labelledby="po-next" data-testid="print-next" className="mb-5 rounded-xl border-2 border-brand-dark bg-white p-4">
        <h2 id="po-next" className="font-display text-lg font-bold text-black">{next.title}</h2><p className="mb-3 text-sm text-mid">{next.detail}</p>
        {canEdit && next.what === 'send' && (
          <Act action="print_order_act" hidden={{ id: o.id, what: 'send' }} label="Send to the printer" className="space-y-3">
            {o.unready.length > 0 && <label className="flex min-h-[44px] items-start gap-2 text-sm text-black" data-testid="print-warning"><input type="checkbox" name="anyway" value="true" className="mt-0.5 size-5 shrink-0" /><span><strong>No approved proof for {o.unready.join(', ')}.</strong> Send without them.</span></label>}
          </Act>)}
        {canEdit && next.what === 'agree' && (
          <div className="grid items-start gap-4 sm:grid-cols-2">
            <Act action="print_order_act" hidden={{ id: o.id, what: 'agree', cost_cents: String(o.cost_cents) }} label={`Agree ${dollarsCents(o.cost_cents)}`} />
            <details><summary className="min-h-[44px] cursor-pointer py-2 text-sm font-semibold text-brand-dark">Ask for another price or date</summary>
              <Act action="print_order_act" hidden={{ id: o.id, what: 'ask' }} label="Send the question" quiet className="space-y-2"><label className={lbl} htmlFor="ask">What should change</label><input id="ask" name="note" required maxLength={500} className={sinput} /></Act></details>
          </div>)}
        {canEdit && next.what === 'receive' && <Act action="print_order_act" hidden={{ id: o.id, what: 'receive' }} label="The prints are here" />}
      </section>
      <div className="grid items-start gap-5 [&>*]:min-w-0 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="min-w-0 space-y-5">
          <section aria-labelledby="po-lines"><h2 id="po-lines" className="mb-2 font-display text-lg font-bold text-black">What to print, {o.total.toLocaleString('en-CA')} {o.total === 1 ? 'piece' : 'pieces'}</h2>
            {o.lines.length === 0 ? <p className="rounded-xl border border-dashed border-border bg-white p-5 text-sm text-mid">No proof is approved yet. Finish the proofs on the <Link href={`/staff/runs/${o.run_id}`} className={link}>run</Link>: each one shows here when you send the order.</p> : (
              <Table head={['Advertiser', 'Size and paper', 'File', 'Quantity']} label="Print lines">
                {o.lines.map((l) => (<tr key={l.id}><td className={td}><span>{l.label.includes(l.number) ? null : `${l.label}, `}<Link href={`/staff/bookings/${l.booking_id}?tab=artwork`} className={link}>{l.label.includes(l.number) ? l.label : l.number}</Link></span></td><td className={td}>{lineSpec(l) || 'Not set'}</td><td className={td}>{l.file_id ? <a href={`/api/artwork/${l.file_id}`} className={link}>Download</a> : <strong className="text-red-700">Missing</strong>}</td>
                  <td className={td}>{draft && canEdit ? <Act action="print_line_set" hidden={{ id: l.id }} label="Save" quiet className="flex items-center gap-2"><input name="quantity" type="number" min={1} max={999999} defaultValue={l.quantity} aria-label={`Quantity for ${l.label}`} className={`${sinput} w-28`} /></Act> : l.quantity.toLocaleString('en-CA')}</td></tr>))}
              </Table>)}
          </section>
          {draft && canEdit ? (
            <Panel title="Order details">
              <Act action="print_order_save" hidden={{ id: o.id }} label="Save the details" className="grid gap-3 sm:grid-cols-2">
                <div><label className={lbl} htmlFor="po_s">Printer</label><select id="po_s" name="supplier_id" defaultValue={o.supplier_id} className={sinput}>{printers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
                <div><label className={lbl} htmlFor="po_due">Prints due</label><input id="po_due" name="due_on" type="date" required max={o.run_date} defaultValue={o.due_on} className={sinput} /></div>
                <div className="sm:col-span-2"><label className={lbl} htmlFor="po_to">Delivery address</label><textarea id="po_to" name="deliver_to" rows={2} maxLength={500} defaultValue={o.deliver_to ?? ''} className={`${sinput} py-2`} /></div>
                <div className="sm:col-span-2"><label className={lbl} htmlFor="po_paper">Paper and finish for the whole order</label><input id="po_paper" name="paper" maxLength={300} defaultValue={o.paper ?? ''} className={sinput} /></div>
                <div className="sm:col-span-2"><label className={lbl} htmlFor="po_note">Note for the printer</label><textarea id="po_note" name="note" rows={2} maxLength={2000} defaultValue={o.note ?? ''} className={`${sinput} py-2`} /></div>
              </Act>
            </Panel>
          ) : (
            <Panel title="Order details"><dl className="grid gap-3 text-sm sm:grid-cols-2">{([['Prints due', day(o.due_on)], ['Delivery address', o.deliver_to], ['Paper and finish', o.paper], ['Note for the printer', o.note], ['Note from the printer', o.printer_note], ['Tracking', o.tracking]] as Array<[string, string | null]>).filter((f) => f[1]).map(([k, v]) => <div key={k}><dt className={lbl}>{k}</dt><dd className="whitespace-pre-wrap text-black">{v}</dd></div>)}</dl>
              {o.photo && <p className="mt-3 text-sm"><a href={`/api/staff/print-photo/${o.id}`} className={link}>Photo of the delivery</a></p>}</Panel>)}
        </div>
        <aside aria-label="Progress and cost" className="space-y-5 text-sm">
          <Panel title="Cost">{o.cost_cents ? <p className="text-black">{dollarsCents(o.cost_cents)} before tax{o.agreed_at ? `, agreed ${when(o.agreed_at)}`.replace(/\.$/, '') : ', not agreed yet'}.</p> : <p className="text-mid">The printer sends a price.</p>}
            {o.bill && <p className="mt-2 text-black">Bill {dollarsCents(o.bill.amount_cents + o.bill.tax_cents)} with HST: {o.bill.status === 'paid' ? `paid ${day(o.bill.paid_on)}` : `to pay by ${day(o.bill.due_on)}`}. {staff.role !== 'ops' && <Link href="/staff/bills" className={link}>Bills to pay</Link>}</p>}</Panel>
          <Panel title="Progress"><ol className="space-y-2">{orderSteps(o).map((s) => <li key={s.label} className={s.at ? 'text-black' : 'text-mid'}><span className="font-semibold">{s.label}</span>{s.at ? <span className="block text-xs text-mid">{when(s.at)}</span> : null}</li>)}</ol></Panel>
          <Panel title="Printer"><p className="text-black">{o.supplier}</p><p><a className={`${link} break-all`} href={`mailto:${o.supplier_email}`}>{o.supplier_email}</a></p>{o.supplier_phone && <p><a className={link} href={`tel:${o.supplier_phone}`}>{o.supplier_phone}</a></p>}
            {canEdit && ['sent', 'accepted', 'printed', 'shipped'].includes(o.status) && <Act action="print_order_act" hidden={{ id: o.id, what: 'link' }} label="Send a new link" quiet className="mt-3" />}</Panel>
          {canEdit && !['received', 'cancelled'].includes(o.status) && (
            <details className="rounded-xl border border-border bg-white px-4"><summary className="min-h-[44px] cursor-pointer py-3 font-semibold text-black">Cancel the order</summary>
              <Act action="print_order_act" hidden={{ id: o.id, what: 'cancel' }} label="Cancel the order" quiet className="space-y-2 pb-4">{!draft && <><label className={lbl} htmlFor="why">Why, for the printer</label><input id="why" name="note" required maxLength={500} className={sinput} /></>}</Act></details>)}
        </aside>
      </div>
    </>
  )
}
