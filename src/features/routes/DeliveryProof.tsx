import { Download } from 'lucide-react'
import { btn, card, h2 } from '@/features/site/Page'
import { calendarDay } from '@/lib/clock'
import { deliveryProof } from '@/server/routes'
import { Coverage } from './Coverage'
import { dueWords } from './model'

/** The advertiser's proof of delivery (0086) on /my-request/[token]: doors, neighbourhoods, dates, a picture of the points and
 *  the photos staff picked. Nothing shows until a route or a drop of the run is confirmed. */
export async function DeliveryProof({ token, status }: { token: string; status: string }) {
  const d = await deliveryProof(token).catch(() => null)
  if (!d) return status !== 'delivered' ? null : (
    <section id="delivery" className={`${card} mt-6 max-w-5xl scroll-mt-24`}><h2 className={`${h2} text-xl`}>Delivery proof</h2><p className="mt-2 text-sm text-mid">Our team is checking the doors and photos of this run. They show here once confirmed.</p></section>)
  const n = (v: number) => v.toLocaleString('en-CA')
  return (
    <section id="delivery" aria-labelledby="delivery-h" className={`${card} mt-6 max-w-5xl scroll-mt-24`} data-testid="delivery-proof">
      <h2 id="delivery-h" className={`${h2} text-xl`}>Delivery proof</h2>
      <p className="mt-2 text-black"><b className="font-display text-3xl font-extrabold">{n(d.doors)}</b> doors confirmed so far, {dueWords(d.first_on, d.last_on)}.</p>
      <div className="mt-5 grid gap-6 md:grid-cols-2">
        <ul className="divide-y divide-border text-sm">
          {d.hoods.map((h) => <li key={h.hood} className="flex justify-between gap-4 py-2"><span className="font-semibold text-black">{h.hood}</span><span className="text-right text-mid">{n(h.doors)} doors, {dueWords(h.first_on, h.last_on)}</span></li>)}
          {d.other_doors > 0 && <li className="flex justify-between gap-4 py-2"><span className="font-semibold text-black">{d.hoods.length ? 'Rest of the area' : d.area}</span><span className="text-mid">{n(d.other_doors)} doors</span></li>}
          {d.photo_count > 0 && <li className="flex justify-between gap-4 py-2"><span className="font-semibold text-black">Photos on file</span><span className="text-mid">{n(d.photo_count)}</span></li>}
        </ul>
        {d.points.length > 0 && <figure><Coverage points={d.points} label={`${d.points.length} places where photos were taken on this run`} /><figcaption className="mt-2 text-xs text-mid">Where photos were taken, rounded to about 100 metres. North is up.</figcaption></figure>}
      </div>
      {d.photos.length > 0 && (
        <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4" data-testid="delivery-photos">{d.photos.map((p) => (
          <li key={p.id}><a href={`/my-request/${token}/delivery/${p.id}`} target="_blank" rel="noopener">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/my-request/${token}/delivery/${p.id}?s=1`} alt={`Delivery photo, ${p.hood}, ${calendarDay(p.on)}`} loading="lazy" className="aspect-square w-full rounded-xl border border-border object-cover" /></a>
            <p className="mt-1 text-xs text-mid">{p.hood}, {calendarDay(p.on)}</p></li>))}</ul>)}
      <a href={`/my-request/${token}/delivery/report`} className={`${btn} mt-5 gap-2`} data-testid="delivery-report"><Download aria-hidden="true" className="size-5" />Delivery report (PDF)</a>
    </section>
  )
}
