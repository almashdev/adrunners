import Link from 'next/link'
import { notFound } from 'next/navigation'
import { MapUpload } from '@/features/routes/MapUpload'
import { EVENT, PROBLEM, type StaffRoute } from '@/features/routes/model'
import { Coverage } from '@/features/routes/Coverage'
import { dueStaff, people, RouteFields, RouteState, sinput, type Person } from '@/features/routes/Staff'
import { scatter } from '@/features/routes/scatter'
import { Act } from '@/features/staff/Act'
import { Live } from '@/features/staff/Live'
import { Back, day, Empty, Panel, Title, when } from '@/features/staff/ui'
import { dollarsCents } from '@/lib/money'
import { door, requireStaff } from '@/server/staff'

interface View extends StaffRoute { instructions: string | null; streets: string | null; map: string | null; finish_note: string | null; back_reason: string | null; start_lat: number | null; start_lng: number | null; photos_needed: number; other_drop: boolean
  drop: { id: string; status: string; amount_cents: number; rate_per_1000_cents: number } | null; distributors: Person[]
  photo_list: Array<{ id: string; taken_at: string; received_at: string; lat: number | null; lng: number | null; accuracy_m: number | null; shared: boolean; picked: boolean; seen_before: boolean }>
  problem_list: Array<{ kind: string; note: string | null; at: string; lat: number | null; lng: number | null }>; events: Array<{ kind: string; who: string; note: string | null; at: string }> }
const spot = (lat: number, lng: number) => `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=18/${lat}/${lng}`
const link = 'font-semibold text-brand-dark underline underline-offset-2'

// One route: who has it, its proof (photos, times, places, notes) and the review. Confirming it confirms its drop.
export default async function RoutePage({ params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff('/staff/routes')
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()
  if (staff.role !== 'admin' && staff.role !== 'ops') return <><Title>Route</Title><Empty>Routes are for Operations and Admins.</Empty></>
  const r = await door<View>(staff, 'ops_read', 'route', { id }).catch(() => null)
  if (!r) notFound()
  const open = ['unassigned', 'offered', 'accepted', 'started', 'sent_back'].includes(r.status), placed = r.photo_list.filter((p) => p.lat !== null)
  const short = r.photo_list.length < r.photos_needed, over = (r.doors_done ?? 0) - r.doors_planned
  return (
    <>
      <Live topics={['runs']} />
      <Back href="/staff/routes">Routes</Back>
      <Title sub={<>{r.hood}. {r.area} run of {day(r.run_date)}. Due {dueStaff(r)}. <Link href={`/staff/routes?run=${r.run_id}`} className={link}>Routes of this run</Link></>}>{r.name}</Title>
      <div className="mb-4"><RouteState r={r} /></div>
      <div className="grid items-start gap-4 lg:grid-cols-[2fr_1fr]">
        <div className="space-y-4">
          {(r.status === 'finished' || r.status === 'approved') && (
            <Panel title={r.status === 'finished' ? 'Check this route' : 'Confirmed'}>
              <p className="text-black"><b className="font-display text-2xl">{(r.doors_done ?? 0).toLocaleString('en-CA')}</b> doors of {r.doors_planned.toLocaleString('en-CA')} planned, {r.photo_list.length} photos ({placed.length} with a place). {r.drop && `${dollarsCents(r.drop.amount_cents)} at ${dollarsCents(r.drop.rate_per_1000_cents)} per 1,000.`}</p>
              {r.finish_note && <p className="mt-2 whitespace-pre-wrap text-sm text-black">{r.distributor}: {r.finish_note}</p>}
              <ul className="mt-2 space-y-1 text-sm font-semibold text-amber-900">
                {over > 0 && <li>{over.toLocaleString('en-CA')} more doors than planned.</li>}
                {r.other_drop && <li>A drop typed by hand for the same run and day is on this distributor&apos;s page. Check that these doors are not paid twice.</li>}
                {r.photo_list.some((p) => p.seen_before) && <li>A photo here was also sent on another route.</li>}
                {placed.length === 0 && <li>No photo has a place: the phone did not allow it.</li>}
              </ul>
              {r.status === 'finished' && <Act action="route_review" hidden={{ id, what: 'confirm' }} label="Confirm the route" className="mt-3" guide="route-confirm" />}
              <details className="mt-3"><summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-black">Send it back</summary>
                <Act action="route_review" hidden={{ id, what: 'back' }} label="Send it back" quiet className="space-y-2"><label className="block text-sm text-black" htmlFor="back">What is missing? The distributor reads this.<textarea id="back" name="reason" required minLength={3} maxLength={500} rows={2} className={`mt-1 py-2 ${sinput}`} /></label></Act></details>
            </Panel>)}
          <Panel title={`Photos: ${r.photo_list.length}, ${r.photos_needed} needed`}>
            {short && open && r.photo_list.length > 0 && <p className="mb-2 text-sm text-mid">The route cannot be finished before it has {r.photos_needed}.</p>}
            {r.photo_list.length === 0 ? <p className="text-sm text-mid">No photos yet. They show here as the distributor sends them.</p> : <>
              <p className="mb-3 text-sm text-mid">The advertiser sees only the photos you pick. Nothing is blurred: do not pick one where a house number, a face or a licence plate can be read.</p>
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3" data-testid="photo-grid">{r.photo_list.map((p) => (
                <li key={p.id} className={`rounded-xl border p-2 ${p.shared ? 'border-brand-dark bg-brand-light' : 'border-border'}`}>
                  <a href={`/api/route-file/photo/${p.id}`} target="_blank" rel="noopener">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/api/route-file/photo/${p.id}?s=1`} alt={`Photo taken ${when(p.taken_at)}`} loading="lazy" className="aspect-square w-full rounded-lg object-cover" /></a>
                  <p className="mt-1 text-xs text-mid">{when(p.taken_at)}{p.lat !== null && p.lng !== null ? <>, <a href={spot(p.lat, p.lng)} target="_blank" rel="noopener noreferrer" className={link}>place</a>{p.accuracy_m !== null ? ` within ${p.accuracy_m} m` : ''}</> : ', no place'}{p.picked ? ', from the gallery' : ''}{p.seen_before ? '. Also on another route' : ''}</p>
                  <Act action="route_photo_share" guide="route-photo-share" hidden={{ id: p.id, on: p.shared ? 'false' : 'true' }} label={p.shared ? 'Shown: hide it' : 'Show to advertisers'} quiet className="mt-1 [&_button]:w-full [&_button]:px-2" /></li>))}</ul></>}
          </Panel>
          {r.problem_list.length > 0 && <Panel title="Notes from the street"><ul className="space-y-1 text-sm text-black">{r.problem_list.map((p, i) => <li key={i}><b>{PROBLEM[p.kind] ?? p.kind}</b>{p.note ? `: ${p.note}` : ''} <span className="text-mid">{when(p.at)}</span>{p.lat !== null && p.lng !== null && <> <a href={spot(p.lat, p.lng)} target="_blank" rel="noopener noreferrer" className={link}>place</a></>}</li>)}</ul></Panel>}
        </div>
        <div className="space-y-4">
          {['unassigned', 'offered', 'accepted'].includes(r.status) && (
            <Panel title="Who has it">
              <Act action="route_save" hidden={{ id }} label={r.distributor_id ? 'Change' : 'Offer the route'} className="space-y-2" guide="route-offer"><label className="block text-sm text-mid" htmlFor="who">They get an email and accept or decline on their page.<select id="who" name="distributor_id" defaultValue={r.distributor_id ?? ''} className={`mt-1 ${sinput}`}><option value="">Nobody</option>{people(r.distributors)}</select></label></Act>
            </Panel>)}
          {!['unassigned', 'offered', 'accepted'].includes(r.status) && <Panel title="Who has it"><p className="text-black">{r.distributor_id ? <Link href={`/staff/distributors/${r.distributor_id}`} className={link}>{r.distributor}</Link> : 'Nobody'}</p>
            {r.started_at && <p className="mt-1 text-sm text-mid">Started {when(r.started_at)}{r.start_lat !== null && r.start_lng !== null && <> <a href={spot(r.start_lat, r.start_lng)} target="_blank" rel="noopener noreferrer" className={link}>here</a></>}{r.finished_at && `, finished ${when(r.finished_at)}`}</p>}</Panel>}
          {placed.length > 0 && <Panel title="Where the photos were taken"><Coverage points={scatter(placed.map((p) => [p.lat!, p.lng!]))} label={`${placed.length} photos with a place`} /><p className="mt-2 text-xs text-mid">Each dot is a photo. North is up. Open a photo&apos;s place for the map.</p></Panel>}
          {open && <Panel title="Edit"><Act action="route_save" hidden={{ id }} label="Save the route" className="space-y-3"><RouteFields v={r} /></Act>
            {r.distributor && <p className="mt-2 text-xs text-mid">{r.distributor} gets an email when you save a change.</p>}
            <div className="mt-4"><MapUpload id={id} has={!!r.map} /></div>
            <details className="mt-3"><summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-black">Cancel this route</summary><Act action="route_cancel" hidden={{ id }} label="Cancel the route" quiet /></details></Panel>}
          <Panel title="What happened"><ul className="space-y-1 text-sm">{r.events.length === 0 && <li className="text-mid">Nothing yet.</li>}{r.events.map((e, i) => <li key={i} className="text-black"><b>{EVENT[e.kind] ?? e.kind}</b> by {e.who}{e.note ? `: ${e.note}` : ''} <span className="text-mid">{when(e.at)}</span></li>)}</ul></Panel>
        </div>
      </div>
    </>
  )
}
