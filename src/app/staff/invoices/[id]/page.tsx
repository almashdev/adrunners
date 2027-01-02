import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { transferWords } from '@/features/pay/transfer-words'
import { Act } from '@/features/staff/Act'
import { Live } from '@/features/staff/Live'
import { InvoiceForm, type Person } from '@/features/staff/Side'
import { SideMoney, type SidePay } from '@/features/staff/SideMoney'
import { sinput } from '@/features/staff/styles'
import { Badge, day, Panel, Title, when } from '@/features/staff/ui'
import { dollarsCents } from '@/lib/money'
import type { Invoice } from '@/server/account'
import { door, requireStaff } from '@/server/staff'

export const dynamic = 'force-dynamic'
const lbl = 'text-xs font-semibold uppercase tracking-wide text-mid'

export default async function InvoiceStaff({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const staff = await requireStaff(`/staff/invoices/${id}`)
  if (!['admin', 'finance'].includes(staff.role)) redirect('/staff')
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()
  const i = await door<(Invoice & SidePay & { id: string }) | null>(staff, 'staff_read', 'invoice', { id })
  if (!i) notFound()
  const draft = i.status === 'draft', people = draft ? (await door<{ people: Person[] }>(staff, 'staff_read', 'invoices')).people : []
  const facts: Array<[string, string | null]> = [['For', i.bill_to], ['Contact', i.contact_name], ['Email', i.email], ['Address', i.address], ['Due', i.due_on ? day(i.due_on) : null], ['Sent', i.sent_at ? when(i.sent_at) : null], ['Reminded', i.reminded_at ? when(i.reminded_at) : null], ['Paid', i.paid_at ? when(i.paid_at) : null], ['Void', i.voided_at ? `${when(i.voided_at)}: ${i.void_reason ?? ''}` : null]]
  const sums: Array<[string, number]> = [['Subtotal', i.subtotal_cents], [`HST ${i.tax_rate_bp / 100}%`, i.tax_cents], ['Total', i.total_cents], ['Paid', i.paid_cents], ['Open', i.owed_cents]]
  const waiting = i.etransfer?.status === 'waiting' ? transferWords(i.etransfer) : null
  return (
    <>
      <Live topics={['money']} />
      <p className="mb-2 text-sm"><Link href="/staff/invoices" className="text-brand-dark underline underline-offset-2">Invoices</Link></p>
      <Title sub={<Badge status={i.late ? 'late' : i.status} />}>{i.number}</Title>
      <div className="grid items-start gap-5 [&>*]:min-w-0 lg:grid-cols-[minmax(0,1fr)_360px]">
        {draft ? <Panel title="Draft"><InvoiceForm people={people} rate={i.tax_rate_bp} due={i.due_on ?? ''} draft={i} /></Panel> : (
          <Panel title="The invoice">
            <dl className="space-y-1 text-sm">{facts.filter((f): f is [string, string] => !!f[1]).map(([k, t]) => <div key={k} className="grid grid-cols-[90px_minmax(0,1fr)] gap-3"><dt className="text-mid">{k}</dt><dd className="break-words text-black">{t}</dd></div>)}</dl>
            <ul className="mt-4 divide-y divide-border border-t border-border text-sm">{i.lines.map((l, n) => <li key={n} className="flex justify-between gap-4 py-2"><span className="min-w-0 break-words text-black">{l.label}{l.quantity !== 1 ? <span className="block text-xs text-mid">{l.quantity.toLocaleString('en-CA')} at {dollarsCents(l.unit_cents)}</span> : null}</span><span className="shrink-0 text-black">{dollarsCents(l.cents)}</span></li>)}</ul>
            <dl className="mt-2 border-t border-border pt-2 text-sm">{sums.map(([k, c]) => <div key={k} className="flex justify-between py-1"><dt className="text-mid">{k}</dt><dd className={k === 'Open' || k === 'Total' ? 'font-bold text-black' : 'text-black'}>{dollarsCents(c)}</dd></div>)}</dl>
            {i.note && <p className="mt-3 whitespace-pre-wrap break-words text-sm text-black">{i.note}</p>}
            <p className="mt-3 flex flex-wrap gap-x-5 text-sm font-semibold"><a href={`/invoice/${i.token}`} className="inline-flex min-h-[44px] items-center text-brand-dark underline underline-offset-2">Page they pay on</a><a href={`/api/receipt?i=${i.token}`} className="inline-flex min-h-[44px] items-center text-brand-dark underline underline-offset-2">PDF</a></p>
          </Panel>)}
        <div className="space-y-5">
          {draft && <Panel title="Send it"><Act action="invoice_act" hidden={{ id: i.id, what: 'send' }} label={`Send ${i.number}`} className="space-y-2"><p className="text-sm text-black">{i.email} gets the saved draft by email, with the page to pay {dollarsCents(i.total_cents)}.</p></Act></Panel>}
          {!draft && <Panel title="Money">
            {waiting && <p className="mb-3 text-sm text-black">They say {dollarsCents(i.etransfer!.amount_cents)} is on its way by e-Transfer. Answer it on <Link href="/staff/reconciliation" className="text-brand-dark underline underline-offset-2">Reconciliation</Link>.</p>}
            {!i.payments.length && !i.owed_cents && <p className="text-sm text-mid">No money came in.</p>}
            <SideMoney s={i} number={i.number} owed={i.owed_cents} admin={staff.role === 'admin'} refund={{ cents: 0, whole: false, what: 'Refund a payment' }} /></Panel>}
          {i.status === 'open' && <Panel title="Reminder"><Act action="invoice_act" hidden={{ id: i.id, what: 'remind' }} label="Send a reminder" quiet className="space-y-2"><p className="text-sm text-black">{i.email} gets {dollarsCents(i.owed_cents)} and the due day by email. Once a day at most.</p></Act></Panel>}
          {i.status !== 'void' && <Panel title="Void">{i.paid_cents > 0 ? <p className="text-sm text-black">There is money on it. Refund it or take the payment back, then void it.</p> : (
            <Act action="invoice_act" hidden={{ id: i.id, what: 'void' }} label={`Void ${i.number}`} quiet className="space-y-2"><p className="text-sm text-black">It stays on the list and cannot be paid.</p><label className={lbl} htmlFor="void_why">Why{draft ? '' : ' (they read this)'}</label><input id="void_why" name="reason" required minLength={3} maxLength={300} className={sinput} /></Act>)}</Panel>}
          {!draft && <Panel title="Copy"><Act action="invoice_act" hidden={{ id: i.id, what: 'copy' }} label="Make a copy to change" quiet className="space-y-2"><p className="text-sm text-black">A sent invoice stays as it is. The copy is a new draft on top of the list.</p></Act></Panel>}
        </div>
      </div>
    </>
  )
}
