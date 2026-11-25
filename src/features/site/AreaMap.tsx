import type { SiteArea } from '@/lib/site-types'

// The coverage map of an area, uploaded by an Admin (Settings, Areas). An image is shown with a link to the full size;
// a PDF is a link that opens it. Fixed aspect box, so the page does not move while the image loads.
export function AreaMap({ slug, name, map }: { slug: string; name: string; map: NonNullable<SiteArea['map']> }) {
  const src = `/area-map/${slug}?v=${map.v}`
  const caption = map.label ?? `Streets our ${name} runs cover`
  return (
    <figure className="mt-10">
      <h3 className="font-display text-xl font-extrabold tracking-tight text-black">Coverage map</h3>
      {map.type === 'application/pdf' ? (
        <p className="mt-2 text-mid">
          <a href={src} target="_blank" rel="noopener" className="font-semibold text-brand-dark underline underline-offset-2">Open the {name} coverage map (PDF)</a>
        </p>
      ) : (
        <a href={src} target="_blank" rel="noopener" className="mt-3 block overflow-hidden rounded-2xl border border-border bg-cream">
          {/* eslint-disable-next-line @next/next/no-img-element -- served by our own route, the optimizer path stays closed */}
          <img src={src} alt={`${name} coverage map: ${caption}`} loading="lazy" decoding="async" className="aspect-[4/3] w-full object-contain transition-transform duration-300 hover:scale-[1.02]" />
        </a>
      )}
      <figcaption className="mt-2 text-sm text-mid">{caption}</figcaption>
    </figure>
  )
}
