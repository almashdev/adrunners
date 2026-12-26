import { isoDay } from '@almash/kit/time'
import { notFound } from 'next/navigation'
import { FileDown } from 'lucide-react'
import { PrinterForm } from '@/features/print/PrinterForm'
import { lineSpec, PRINT_COPY as C, printPrice, printStatus, printStep } from '@/features/print/copy'
import { Page } from '@/features/site/Page'
import { calendarDay } from '@/lib/clock'
import { fileSize } from '@/lib/file-size'
import { meta } from '@/lib/page-meta'
import { printJob } from '@/server/print-job'

export const metadata = meta({ title: 'Print order', description: 'A print order from AdRunners: the files, the sizes, the quantities and where it goes.', path: '/print-job', noindex: true })
const input = 'mt-1 min-h-[48px] w-full rounded-lg border border-mid/50 bg-white px-3 py-2 text-black'
const label = 'block text-sm font-semibold text-black'

// The printer's page (0095), opened by the link in their email only. It never shows what an advertiser pays or how to reach them.
export default async function PrintJobPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const j = await printJob(token)
  if (!j) notFound()
  const step = printStep(j), price = printPrice(j)
  const today = isoDay(new Date())
  const priceForm = (
    <PrinterForm token={token} what="accept" label={j.cost_cents ? 'Change my price' : 'Accept and send my price'}>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={label}>Your price before tax, dollars<input name="cost" required inputMode="decimal" defaultValue={j.cost_cents ? (j.cost_cents / 100).toFixed(2) : ''} placeholder="850.00" className={input} /></label>
        <label className={label}>Ready on<input name="ready_on" type="date" required min={today} defaultValue={j.ready_on ?? j.due_on} className={input} /></label>
      </div>
      <label className={label}>Note for us (optional)<textarea name="note" rows={2} maxLength={1000} defaultValue={j.printer_note ?? ''} className={input} /></label>
      <p className="text-sm text-mid">{C.acceptHelp}</p>
    </PrinterForm>)
  return (
    <Page tag={C.tag} title={`${j.number} for ${j.printer}`} trail={[['Home', '/'], ['Print order']]} path="/print-job" lead={step === 'cancelled' ? printStatus(j) : `${j.total.toLocaleString('en-CA')} ${j.total === 1 ? 'piece' : 'pieces'} for the ${j.area} run, due ${calendarDay(j.due_on)}.`}>
      {step !== 'cancelled' && (
        <div className="space-y-10">
          <section aria-labelledby="pj-next" className="rounded-2xl border border-border bg-cream p-5 sm:p-6" data-testid="printer-next">
            <h2 id="pj-next" className="font-display text-xl font-bold text-black">{step === 'accept' ? C.accept : 'What is next'}</h2>
            {step !== 'accept' && <p className="mt-2 text-black" role="status">{printStatus(j)}</p>}
            {price && <p className="mt-1 text-mid">{price}{j.ready_on ? `, ready ${calendarDay(j.ready_on)}` : ''}{j.tracking ? `, tracking ${j.tracking}` : ''}</p>}
            <div className="mt-4 space-y-6">
              {step === 'accept' && priceForm}
              {step === 'wait' && <details><summary className="min-h-[44px] cursor-pointer font-semibold text-brand-dark">Change my price or date</summary><div className="mt-3">{priceForm}</div></details>}
              {step === 'print' && <PrinterForm token={token} what="printed" label="Mark as printed" />}
              {step === 'ship' && (
                <PrinterForm token={token} what="shipped" label="Mark as shipped">
                  <label className={label}>Tracking number<input name="tracking" maxLength={200} className={input} /></label>
                  <label className={label}>Or a photo of the boxes<input name="photo" type="file" accept="image/png,image/jpeg" className="mt-1 block w-full text-base file:mr-3 file:min-h-[44px] file:rounded-lg file:border-0 file:bg-black file:px-4 file:font-semibold file:text-white" /></label>
                </PrinterForm>)}
              {(step === 'print' || step === 'ship') && (
                <details><summary className="min-h-[44px] cursor-pointer font-semibold text-brand-dark">{C.late}</summary><div className="mt-3"><PrinterForm token={token} what="date" label="Send the new date"><label className={label}>Ready on<input name="ready_on" type="date" required min={today} defaultValue={j.ready_on ?? ''} className={input} /></label></PrinterForm></div></details>)}
            </div>
          </section>
          <section aria-labelledby="pj-files"><h2 id="pj-files" className="font-display text-xl font-bold text-black">{C.filesHeading}</h2>
            {j.paper && <p className="mt-2 text-black">Paper and finish: {j.paper}</p>}
            <ul className="mt-3 divide-y divide-border rounded-2xl border border-border bg-white" data-testid="print-lines">
              {j.lines.map((l, i) => (
                <li key={i} className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="min-w-0"><p className="font-semibold text-black">{l.label}</p><p className="text-sm text-mid">{lineSpec(l) || 'Size as in the file'}</p></div>
                  <div className="flex items-center gap-4"><p className="font-display text-lg font-extrabold text-black">{l.quantity.toLocaleString('en-CA')}</p>
                    {l.file && <a href={`/api/print-job/${token}/${l.file}`} className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-mid/50 bg-white px-4 text-sm font-semibold text-black hover:border-black"><FileDown aria-hidden className="size-4" />Download{l.file_bytes ? <span className="font-normal text-mid">{fileSize(l.file_bytes)}</span> : null}<span className="sr-only"> for {l.label}</span></a>}</div>
                </li>))}
            </ul></section>
          <section aria-labelledby="pj-to"><h2 id="pj-to" className="font-display text-xl font-bold text-black">{C.deliverHeading}</h2>
            <p className="mt-2 whitespace-pre-wrap text-black">{j.deliver_to}</p>{j.note && <p className="mt-2 whitespace-pre-wrap text-mid">{j.note}</p>}</section>
        </div>)}
    </Page>
  )
}
