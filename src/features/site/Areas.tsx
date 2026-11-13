'use client'

import Link from 'next/link'
import { useFadeUp } from '@/features/site/hooks/useFadeUp'
import { useSite } from './SiteContext'

const staggerMap = ['stagger-1', 'stagger-2', 'stagger-3', 'stagger-4', 'stagger-5', 'stagger-6']

export function Areas() {
  const headerRef = useFadeUp()
  const { site } = useSite()
  const areasList: Array<{ icon: string; name: string; slug: string | null; sub: string }> = [
    ...site.areas.map((a) => ({ icon: a.icon ?? '📍', name: a.name, slug: a.slug, sub: 'Active distribution zones' })),
    { icon: '➕', name: 'More Areas', slug: null, sub: 'Expanding regularly, ask us' },
  ]

  return (
    <section id="areas" className="bg-cream py-20 lg:py-28">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div ref={headerRef} className="fade-up">
          <span className="section-tag">Coverage</span>
          <h2 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-black sm:text-4xl">
            Serving the GTA and Surrounding Areas
          </h2>
          <div className="mt-4 h-[3px] w-12 rounded-full bg-brand" />
        </div>

        {/* Grid */}
        <div className="mt-12 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {areasList.map((area, i) => (
            <AreaCard key={area.name} area={area} stagger={staggerMap[i] ?? ""} />
          ))}
        </div>

        {/* Footer note */}
        <p className="mt-8 text-sm text-mid">
          Don&apos;t see your area? We&apos;re expanding. Reach out and we&apos;ll let
          you know when your neighbourhood is available.
        </p>
      </div>
    </section>
  )
}

function AreaCard({
  area,
  stagger,
}: {
  area: { icon: string; name: string; slug: string | null; sub: string }
  stagger: string
}) {
  const ref = useFadeUp<HTMLAnchorElement & HTMLDivElement>()

  const content = (
    <div className="flex items-center gap-4">
      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-brand-light text-2xl transition-transform duration-200 group-hover:scale-110">
        {area.icon}
      </div>
      <div>
        <h3 className="font-display text-base font-bold text-black">{area.name}</h3>
        <p className="mt-0.5 text-sm text-mid">{area.sub}</p>
      </div>
      {area.slug && (
        <span className="ml-auto text-brand opacity-0 transition-all duration-200 group-hover:opacity-100 group-hover:translate-x-1" aria-hidden="true">→</span>
      )}
    </div>
  )

  if (area.slug) {
    return (
      <Link
        href={`/areas/${area.slug}`}
        ref={ref}
        className={`fade-up ${stagger} group flex rounded-2xl border border-border bg-white p-6
          transition-all duration-250 hover:border-brand hover:shadow-lg hover:shadow-brand/10 hover:-translate-y-0.5`}
      >
        {content}
      </Link>
    )
  }

  return (
    <div
      ref={ref}
      className={`fade-up ${stagger} group flex rounded-2xl border border-dashed border-border bg-white p-6 opacity-55`}
    >
      {content}
    </div>
  )
}
