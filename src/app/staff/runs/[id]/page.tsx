import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Act } from '@/features/staff/Act'
import { GoodToGo } from '@almash/kit/ready'
import type { ReadyLine } from '@almash/kit/ready/model'
import '@almash/kit/ready/ready.css'
import { RunPhotos, type RunPhotoSet } from '@/features/staff/RunPhotos'
import { sbtn, sinput } from '@/features/staff/styles'
import { Live } from '@/features/staff/Live'
import { RunRoutesSlot } from '@/features/staff/RunRoutesSlot'
import { PRINT_WORD, readyFor, runNext, type RunPrint, type RunTab } from '@/features/staff/runs-view'
import { Tabs } from '@/features/staff/Tabs'
import { Badge, day, Empty, FillBar, Panel, STATUS_WORD, Table, td, when } from '@/features/staff/ui'
import { door, requireStaff } from '@/server/staff'

interface Run { id: string; area_id: string; area: string; run_date: string; status: string; capacity: number; open_slots: number; notes: string | null; artwork_due: string; unready: string[]; next: string[]; print: RunPrint | null; ready: ReadyLine[] | null; photos: RunPhotoSet
  bookings: Array<{ id: string; number: string; status: string; money?: string | null; business_name: string | null; industry: string | null; quantity: number | null; size: string | null; artwork_status: string; proof_status: string; own_prints: boolean; ready: boolean }>
  open_industries: Array<{ id: string; name: string }>; other_runs: Array<{ id: string; run_date: string; open_slots: number }>; history: Array<{ at: string; from: string | null; to: string; by: string | null }> }
const lbl = 'mb-1 block text-xs font-semibold text-mid'
const link = 'font-semibold text-brand-dark underline underline-offset-2'
const PROOF: Record<string, string> = { none: 'Proof not sent', sent: 'Waiting for their approval', approved: 'Proof approved', changes: 'Changes asked' }
const TABS: Array<[RunTab, string]> = [['slots', 'Slots'], ['print', 'Print'], ['routes', 'Routes and photos'], ['plan', 'Date and notes'], ['history', 'History']]

export default async function RunPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const staff = await requireStaff(`/staff/runs/${id}`)
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()
  const canRun = staff.role === 'admin' || staff.role === 'ops'
  const r = await door<Run | null>(staff, 'staff_read', 'run', { id })
  if (!r) notFound()
  const printers = canRun && !r.print ? (await door<Array<{ id: string; name: string; status: string }>>(staff, 'staff_read', 'suppliers')).filter((s) => s.status === 'active') : []
  const next = runNext(r), booked = r.capacity - r.open_slots, live = r.bookings.length > 0
  const panels: Record<RunTab, React.ReactNode> = {
    slots: <>
      {r.bookings.length === 0 ? <Empty>No business is on this run yet. Offer it from a <Link href="/staff/leads" className={link}>lead</Link> or a <Link href="/staff/bookings?status=requested" className={link}>slot request</Link>.</Empty> : (
        <Table head={['Slot', 'Business', 'Industry', 'Doors', 'Status', 'Artwork']} label="Slots on this run">
          {r.bookings.map((b) => (<tr key={b.id} data-testid="run-booking"><td className={td}><Link className={link} href={`/staff/bookings/${b.id}`}>{b.number}</Link></td><td className={td}>{b.business_name}</td><td className={td}>{b.industry}</td><td className={td}>{b.quantity?.toLocaleString('en-CA')}</td><td className={td}><Badge status={b.status} />{b.money && <span className="mt-1 block text-xs font-semibold text-amber-900">{b.money}</span>}</td>
            <td className={td}>{b.own_prints ? 'Brings its own prints' : b.ready ? <span className="font-semibold text-emerald-800">Ready to print</span> : <Link className={link} href={`/staff/bookings/${b.id}?tab=artwork`}>{b.artwork_status === 'missing' ? 'Artwork missing' : PROOF[b.proof_status] ?? b.proof_status}</Link>}</td></tr>))}
        </Table>)}
      {r.status === 'planned' && r.open_slots > 0 && (
        <Panel title="Industries still open"><p className="mb-3 text-sm text-mid">{r.open_slots} {r.open_slots === 1 ? 'slot is' : 'slots are'} open. Each of these can take one.</p>
          <ul className="flex flex-wrap gap-2 text-sm" data-testid="open-industries">{r.open_industries.map((i) => <li key={i.id} className="rounded-full border border-border bg-cream px-3 py-1 text-black">{i.name}</li>)}</ul></Panel>)}
    </>,
    print: r.print ? (
      <Panel title={`Print order ${r.print.number}`}><p className="text-sm text-black">{r.print.supplier}: {PRINT_WORD[r.print.status] ?? r.print.status}{r.print.late ? ', late' : ''}. Due {day(r.print.due_on)}{r.print.ready_on ? `, ready ${day(r.print.ready_on)}` : ''}.</p>
        {staff.role !== 'sales' && <p className="mt-3"><Link href={`/staff/print/${r.print.id}`} className={sbtn}>Open the order</Link></p>}</Panel>
    ) : !['planned', 'printing'].includes(r.status) ? <Empty>This run had no print order.</Empty> : booked === 0 ? <Empty>Nothing is booked on this run yet, so there is nothing to print.</Empty> : !canRun ? <Empty>Operations makes the print order for this run.</Empty> : (
      <>
        <p><Link href={`/staff/supplier-prices?run=${r.id}`} className={`${link} inline-flex min-h-11 items-center`}>Compare print prices for this run</Link></p>
        <Panel title="Make a print order">
          {printers.length === 0 ? <p className="text-sm text-black">Add your printer first, under <Link href="/staff/print/partners" className={link}>Print partners</Link>.</p> : (
            <Act action="print_order_new" hidden={{ run_id: r.id }} label="Make the order" className="space-y-3">
              <div><label className={lbl} htmlFor="supplier">Printer</label><select id="supplier" name="supplier_id" required className={sinput}>{printers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
              <p className="text-xs text-mid">The order lists each approved proof with its size and quantity. You check it before it goes to the printer.</p>
            </Act>)}
        </Panel>
        {r.next.includes('printing') && (
          <Panel title="Printed without an order">
            <Act action="run_move" hidden={{ id: r.id, to: 'printing' }} label="Send to print" quiet className="space-y-3">
              {r.unready.length > 0 ? <label className="flex min-h-[44px] items-start gap-2 text-sm text-black" data-testid="print-warning"><input type="checkbox" name="anyway" value="true" className="mt-0.5 size-5 shrink-0" /><span><strong>No approved proof for {r.unready.join(', ')}.</strong> Send without them.</span></label>
                : <p className="text-sm text-mid">Use this when the prints are arranged another way.</p>}
            </Act>
          </Panel>)}
      </>),
    routes: <><RunRoutesSlot runId={r.id} />{canRun && r.photos.open && <div className="mt-4"><Panel title={`Delivery photos: ${r.photos.have}`}><RunPhotos runId={r.id} photos={r.photos} when={Object.fromEntries(r.photos.list.map((p) => [p.id, when(p.at)]))} /></Panel></div>}</>,
    plan: !canRun ? <Panel title="Notes"><p className="whitespace-pre-wrap text-sm text-black">{r.notes || 'No notes.'}</p></Panel> : <>
      <Panel title="Slots and notes">
        <Act action="run_set" hidden={{ id: r.id }} label="Save" className="space-y-3">
          <div><label className={lbl} htmlFor="capacity">Slots</label><input id="capacity" name="capacity" type="number" min={1} max={500} defaultValue={r.capacity} className={`${sinput} max-w-32`} /></div>
          <div><label className={lbl} htmlFor="notes">Notes</label><textarea id="notes" name="notes" rows={3} maxLength={1000} defaultValue={r.notes ?? ''} className={`${sinput} py-2`} /></div>
        </Act>
      </Panel>
      {r.status === 'planned' && <>
        <Panel title="Move the date">
          <Act action="run_date_set" hidden={{ id: r.id }} label="Move the run" className="space-y-3">
            <div><label className={lbl} htmlFor="run_date">New date</label><input id="run_date" name="run_date" type="date" required defaultValue={r.run_date} className={`${sinput} max-w-56`} /></div>
            <div><label className={lbl} htmlFor="mv_reason">Why, for the advertisers (optional)</label><input id="mv_reason" name="reason" maxLength={500} className={sinput} /></div>
            <label className="flex min-h-[44px] items-center gap-2 text-sm text-black"><input type="checkbox" name="anyway" value="true" className="size-5" />Another run in that month is fine</label>
            <p className="text-xs text-mid">{live ? `Each of the ${r.bookings.length === 1 ? 'businesses' : `${r.bookings.length} businesses`} on this run gets an email with the new date.` : 'No business is on this run, so nobody is told.'}</p>
          </Act>
        </Panel>
        <Panel title="Skip this run">
          {live && r.other_runs.length === 0 ? <p className="text-sm text-black">Businesses are on this run and the area has no other planned run. <Link href="/staff/runs" className={link}>Add a run</Link> first, then skip this one.</p> : (
            <Act action="run_skip" hidden={{ id: r.id }} label="Skip the run" quiet className="space-y-3">
              {live && <div><label className={lbl} htmlFor="to_run">Move the businesses to</label><select id="to_run" name="to_run" required className={sinput}>{r.other_runs.map((o) => <option key={o.id} value={o.id}>{day(o.run_date)} ({o.open_slots} open)</option>)}</select></div>}
              <div><label className={lbl} htmlFor="sk_reason">Why{live ? ', for the advertisers' : ''} (optional)</label><input id="sk_reason" name="reason" maxLength={500} className={sinput} /></div>
              <p className="text-xs text-mid">{live ? 'All of them move and get an email, or nothing changes. ' : ''}The website stops offering this date.</p>
            </Act>)}
        </Panel>
      </>}
    </>,
    history: r.history.length === 0 ? <Empty>No changes yet.</Empty> : <Panel title="History"><ul className="space-y-1 text-sm text-mid">{r.history.map((h, i) => <li key={i}>{when(h.at)}: {STATUS_WORD[h.from ?? ''] ?? h.from} to {STATUS_WORD[h.to] ?? h.to}{h.by ? `, by ${h.by}` : ''}</li>)}</ul></Panel>
  }
  return (
    <>
      <Live topics={['runs', 'bookings']} />
      <p className="mb-2 text-sm"><Link href="/staff/runs" className="text-brand-dark underline underline-offset-2">All runs</Link></p>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="font-display text-2xl font-extrabold tracking-tight text-black">{r.area}, {day(r.run_date)}</h1><p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-mid"><Badge status={r.status} />{r.status === 'planned' && <span>Artwork by {day(r.artwork_due)}</span>}</p></div>
        <div className="w-full sm:w-56"><FillBar booked={booked} capacity={r.capacity} /></div>
      </div>
      <section aria-labelledby="run-next" data-testid="run-next" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-brand-dark bg-white p-4">
        <div className="min-w-0"><h2 id="run-next" className="font-display text-lg font-bold text-black">{next.title}</h2><p className="text-sm text-mid">{next.detail}</p></div>
        {next.to ? canRun && <Act action="run_move" hidden={{ id: r.id, to: next.to }} label={next.label!} /> : next.label && (!next.url || staff.role !== 'sales') ? <Link href={next.url ?? `/staff/runs/${r.id}?tab=${next.tab}`} scroll={!!next.url} className={`${sbtn} min-h-[44px]`}>{next.label}</Link> : null}
      </section>
      {r.ready && booked > 0 && (
        <div className="mb-5 space-y-3">
          <GoodToGo lines={readyFor(r.ready, staff.role)} what="this run" />
          {canRun && !next.to && r.status === 'printing' && (
            <details className="rounded-xl border border-border bg-white px-4"><summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-black">Send it out anyway</summary>
              <Act action="run_move" hidden={{ id: r.id, to: 'out' }} label="Out for delivery" quiet className="space-y-3 pb-4">
                <label className="flex min-h-[44px] items-center gap-2 text-sm text-black"><input type="checkbox" name="anyway" value="true" required className="size-5 shrink-0" />I know what is missing and the runners leave now</label>
              </Act></details>)}
        </div>)}
      <Tabs label="Parts of this run" tabs={TABS.map(([t, label]) => ({ id: t, label, dot: next.tab === t, panel: panels[t] }))} />
    </>
  )
}
