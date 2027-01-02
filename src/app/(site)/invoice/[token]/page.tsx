import { notFound } from 'next/navigation'
import { PaySide } from '@/features/pay/SideForms'
import { transferWords } from '@/features/pay/transfer-words'
import { runDate } from '@/features/request/OpenRuns'
import { card, Page } from '@/features/site/Page'
import { dollarsCents } from '@/lib/money'
import { meta } from '@/lib/page-meta'
import { setting, writeTo } from '@/lib/site-types'
import { calendarDay } from '@/lib/clock'
import { invoiceBy } from '@/server/invoice'
import { siteData } from '@/server/site'

export const dynamic = 'force-dynamic'
export const metadata = meta({ title: 'Your AdRunners Invoice', description: 'Your invoice from AdRunners: what it is for, what is paid and what is left to pay, with a PDF copy and a secure way to pay it online.', path: '/invoice', noindex: true })
const ok = 'rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-sm text-emerald-900'

// An invoice to anyone (0198). The long link is the key; the email that carried it went to the person it is for.
export default async function InvoicePage({ params }: { params: Promise<{ token: string }> }) {
  const [i, site] = await Promise.all([invoiceBy((await params).token), siteData()])
  if (!i) notFound()
  const told = transferWords(i.etransfer), help = writeTo(setting(site, 'support_email'))
  const sums: Array<[string, number]> = [['Subtotal', i.subtotal_cents], [`HST ${i.tax_rate_bp / 100}%`, i.tax_cents], ['Total', i.total_cents], ...(i.paid_cents ? [['Paid', -i.paid_cents] as [string, number]] : []), ...(i.status === 'open' && i.paid_cents ? [['Left to pay', i.owed_cents] as [string, number]] : [])]
  return (
    <Page tag="Invoice" title={`Invoice ${i.number}`} trail={[['Home', '/'], ['Invoice']]} path="/invoice" art={false} lead={`For ${i.bill_to}.${i.due_on && i.status === 'open' ? ` Due ${runDate(i.due_on)}.` : ''}`}>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,0.8fr)]">
        <section className={card} data-testid="invoice" aria-labelledby="lines-h">
          <h2 id="lines-h" className="font-display text-xl font-bold text-black">What it is for</h2>
          <ul className="mt-3 divide-y divide-border text-sm">{i.lines.map((l, n) => (
            <li key={n} className="flex justify-between gap-6 py-2.5"><span className="min-w-0 break-words text-black">{l.label}{l.quantity !== 1 ? <span className="block text-mid">{l.quantity.toLocaleString('en-CA')} at {dollarsCents(l.unit_cents)}</span> : null}</span><span className="font-medium text-black">{dollarsCents(l.cents)}</span></li>))}</ul>
          <dl className="mt-3 border-t border-black/15 pt-2 text-sm">{sums.map(([k, c]) => <div key={k} className="flex justify-between gap-6 py-1.5"><dt className={k === 'Total' || k === 'Left to pay' ? 'font-semibold text-black' : 'text-mid'}>{k}</dt><dd className={k === 'Total' || k === 'Left to pay' ? 'font-bold text-black' : 'font-medium text-black'}>{dollarsCents(c)}</dd></div>)}</dl>
          {i.note && <p className="mt-4 whitespace-pre-wrap break-words text-sm text-black">{i.note}</p>}
          <p className="mt-4 text-sm text-mid">{[i.sent_at ? `Sent ${calendarDay(i.sent_at)}` : null, i.hst_number ? `HST ${i.hst_number}` : null].filter(Boolean).join(', ')}</p>
        </section>
        <div className="space-y-4">
          {i.status === 'void' ? <p role="status" className={card}>This invoice was taken back, so there is nothing to pay.</p>
            : i.status === 'paid' ? <div role="status" data-testid="paid" className={ok}><p className="font-semibold">This invoice is paid. Thank you.</p></div>
            : (
              <section className={card} aria-labelledby="pay-h"><h2 id="pay-h" className="font-display text-xl font-bold text-black">{dollarsCents(i.owed_cents)} to pay</h2>
                {told && <p role="status" data-testid="transfer-told" className="mt-2 text-sm font-semibold text-black">{told.message}</p>}
                {!told?.waiting && <div className="mt-4"><PaySide kind="invoice" token={i.token} label={`Pay ${dollarsCents(i.owed_cents)}`} /></div>}
              </section>)}
          <p className="text-sm"><a href={`/api/receipt?i=${i.token}`} className="inline-flex min-h-[44px] items-center font-semibold text-brand-dark underline underline-offset-2">{i.status === 'paid' ? 'Receipt (PDF)' : 'Invoice (PDF)'}</a></p>
          <p className="text-sm text-mid">A question about it? Write to <a className="underline" href={help.href}>{help.text}</a> with {i.number}.</p>
        </div>
      </div>
    </Page>
  )
}
