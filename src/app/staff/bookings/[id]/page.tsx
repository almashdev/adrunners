import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArtworkUpload } from '@/features/account/ArtworkUpload'
import { fileSize } from '@/lib/file-size'
import { Act, sinput } from '@/features/staff/Act'
import { TextButton } from '@/features/staff/Phone'
import { Live } from '@/features/staff/Live'
import { Badge, day, dollars, Panel, STATUS_WORD, Title, when } from '@/features/staff/ui'
import { door, requireStaff } from '@/server/staff'

interface Booking { id: string; number: string; status: string; created_at: string; business_name: string | null; contact_name: string | null; email: string | null; phone: string | null
  area: string | null; run_id: string | null; run_date: string | null; slot_type: string; industry_id: string | null; industry: string | null; service: string | null; quantity: number | null
  config: Record<string, unknown>; estimate_cents: number | null; artwork_status: string; artwork_note: string | null; landing_page: boolean; message: string | null; next: string[]
  runs: Array<{ id: string; run_date: string; open_slots: number }>; history: Array<{ at: string; from: string | null; to: string; by: string | null }>; notes: Array<{ at: string; body: string; by: string | null }> }
const MOVE_LABEL: Record<string, string> = { quoted: 'Mark as quoted', booked: 'Book the slot', artwork_ok: 'Approve artwork', printed: 'Mark as printed', delivered: 'Mark as delivered', cancelled: 'Cancel' }

export default async function BookingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const staff = await requireStaff(`/staff/bookings/${id}`)
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()
  const [b, industries, files, phone] = await Promise.all([door<Booking | null>(staff, 'staff_read', 'booking', { id }), door<Array<{ id: string; name: string }>>(staff, 'staff_read', 'industries'),
    door<Array<{ id: string; label: string | null; bytes: number; created_at: string; by: string }>>(staff, 'staff_read', 'artwork', { id }), door<{ line: string }>(staff, 'staff_read', 'calls')])
  if (!b) notFound()
  const facts: Array<[string, string | null]> = [['Business', b.business_name], ['Contact', b.contact_name], ['Email', b.email], ['Phone', b.phone], ['Area', b.area], ['Run', b.run_date ? day(b.run_date) : 'No run yet'],
    ['Slot', b.slot_type], ['Industry', b.industry], ['Doors', b.quantity ? b.quantity.toLocaleString('en-CA') : null], ['Estimate', dollars(b.estimate_cents) || null], ['Landing page add-on', b.landing_page ? 'Yes' : null], ['Sent', when(b.created_at)]]
  return (
    <>
      <Live topics={['bookings', 'runs']} />
      <p className="mb-2 text-sm"><Link href="/staff/bookings" className="text-brand-dark underline underline-offset-2">All slot requests</Link></p>
      <Title sub={<span className="flex items-center gap-2"><Badge status={b.status} /> Artwork <Badge status={b.artwork_status} /></span>}>Slot request {b.number}</Title>
      <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
        <div className="space-y-5">
          <Panel title="Details">
            <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
              {facts.filter((f): f is [string, string] => !!f[1]).map(([k, v]) => (<div key={k}><dt className="text-xs font-semibold uppercase tracking-wide text-mid">{k}</dt><dd className="text-sm text-black">{k === 'Email' ? <a className="underline" href={`mailto:${v}`}>{v}</a> : k === 'Phone' ? <a className="underline" href={`tel:${v}`}>{v}</a> : v}</dd></div>))}
            </dl>
            {b.phone && phone.line && <div className="mt-4"><TextButton phone={b.phone} canSend={staff.role !== 'finance'} /></div>}
            {b.message && <p className="mt-4 whitespace-pre-wrap rounded-lg bg-cream p-3 text-sm text-black">{b.message}</p>}
          </Panel>
          <Panel title="Notes">
            <Act action="booking_note" hidden={{ id: b.id }} label="Add note" className="space-y-2"><label className="sr-only" htmlFor="note">Note</label><textarea id="note" name="note" rows={2} maxLength={2000} className={`${sinput} py-2`} placeholder="What was said, what is next" /></Act>
            <ul className="mt-4 divide-y divide-border">{b.notes.map((n, i) => <li key={i} className="py-2 text-sm"><p className="whitespace-pre-wrap text-black">{n.body}</p><p className="text-xs text-mid">{n.by ?? 'Staff'}, {when(n.at)}</p></li>)}</ul>
          </Panel>
          <Panel title="History">
            <ul className="space-y-1 text-sm text-mid">
              {b.history.map((h, i) => <li key={i}>{when(h.at)}: {STATUS_WORD[h.from ?? ''] ?? h.from} to {STATUS_WORD[h.to] ?? h.to}{h.by ? `, by ${h.by}` : ''}</li>)}
              <li>{when(b.created_at)}: request sent from the website</li>
            </ul>
          </Panel>
        </div>
        <div className="space-y-5">
          <Panel title="Next step">
            {b.next.length === 0 ? <p className="text-sm text-mid">This slot booking is finished.</p> : (
              <div className="flex flex-col gap-2">{b.next.map((to) => <Act key={to} action="booking_move" hidden={{ id: b.id, to }} label={MOVE_LABEL[to] ?? to} quiet={to === 'cancelled'} />)}</div>)}
          </Panel>
          <Panel title="Run and industry">
            <Act action="booking_set" hidden={{ id: b.id }} label="Save run and industry" className="space-y-3">
              <div><label className="text-xs font-semibold uppercase tracking-wide text-mid" htmlFor="run_id">Run</label>
                <select id="run_id" name="run_id" defaultValue={b.run_id ?? ''} className={sinput}><option value="">No run yet</option>{b.runs.map((r) => <option key={r.id} value={r.id}>{day(r.run_date)} ({r.open_slots} open)</option>)}{b.run_id && !b.runs.some((r) => r.id === b.run_id) && <option value={b.run_id}>{day(b.run_date)}</option>}</select></div>
              <div><label className="text-xs font-semibold uppercase tracking-wide text-mid" htmlFor="industry_id">Industry</label>
                <select id="industry_id" name="industry_id" defaultValue={b.industry_id ?? ''} className={sinput}><option value="">Not set</option>{industries.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></div>
              <div><label className="text-xs font-semibold uppercase tracking-wide text-mid" htmlFor="estimate_cents">Price, dollars</label>
                <input id="estimate_cents" name="estimate_cents" inputMode="decimal" defaultValue={b.estimate_cents === null ? '' : String(b.estimate_cents / 100)} className={sinput} /></div>
            </Act>
          </Panel>
          <Panel title="Artwork">
            {b.artwork_status === 'approved' ? <p className="text-sm text-mid">Artwork is approved.</p> : (
              <Act action="booking_set" hidden={{ id: b.id, artwork_status: b.artwork_status === 'missing' ? 'received' : 'missing' }} label={b.artwork_status === 'missing' ? 'Mark artwork as received' : 'Mark artwork as missing'} className="space-y-2">
                <label className="text-xs font-semibold uppercase tracking-wide text-mid" htmlFor="artwork_note">Where the file is</label>
                <input id="artwork_note" name="artwork_note" defaultValue={b.artwork_note ?? ''} maxLength={500} className={sinput} placeholder="For example: emailed on Nov 13" />
              </Act>)}
            {files.length > 0 && <ul className="mt-4 divide-y divide-border" data-testid="artwork-files">{files.map((f) => <li key={f.id} className="py-2 text-sm"><a href={`/api/artwork/${f.id}`} className="font-medium text-brand-dark underline underline-offset-2">{f.label || 'Artwork file'}</a><p className="text-xs text-mid">{fileSize(f.bytes)}, {f.by}, {when(f.created_at)}</p></li>)}</ul>}
            {staff.role !== 'finance' && !['printed', 'delivered', 'cancelled'].includes(b.status) && <div className="mt-4"><ArtworkUpload bookingId={b.id} maxMb={25} compact /></div>}
          </Panel>
        </div>
      </div>
    </>
  )
}
