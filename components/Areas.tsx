'use client'

import Link from 'next/link'
import { useFadeUp } from '@/hooks/useFadeUp'

const areasList = [
  { icon: '🏙️', name: 'Mississauga', slug: 'mississauga', sub: 'Active distribution zones' },
  { icon: '🏡', name: 'Oakville', slug: 'oakville', sub: 'Active distribution zones' },
  { icon: '🌆', name: 'Etobicoke', slug: 'etobicoke', sub: 'Active distribution zones' },
  { icon: '🏘️', name: 'Brampton', slug: 'brampton', sub: 'Active distribution zones' },
  { icon: '🏞️', name: 'Burlington', slug: 'burlington', sub: 'Active distribution zones' },
  { icon: '➕', name: 'More Areas', slug: null, sub: 'Expanding regularly — ask us' },
]

export function Areas() {
  const headerRef = useFadeUp()

  return (
    <section id="areas" className="bg-cream py-20 lg:py-28">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div ref={headerRef} className="fade-up">
          <span className="text-sm font-medium uppercase tracking-wide text-mid">
            Coverage
          </span>
          <h2 className="mt-2 font-display text-3xl font-extrabold text-black sm:text-4xl">
            Serving the GTA and Surrounding Areas
          </h2>
          <div className="mt-4 h-[3px] w-12 bg-orange" />
        </div>

        {/* Grid */}
        <div className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {areasList.map((area) => (
            <AreaCard key={area.name} area={area} />
          ))}
        </div>

        {/* Footer note */}
        <p className="mt-7 text-sm text-mid">
          Don&apos;t see your area? We&apos;re expanding. Reach out and we&apos;ll let
          you know when your neighbourhood is available.
        </p>
      </div>
    </section>
  )
}

function AreaCard({
  area,
}: {
  area: { icon: string; name: string; slug: string | null; sub: string }
}) {
  const ref = useFadeUp()

  const content = (
    <div className="flex items-center gap-4">
      <span className="text-2xl">{area.icon}</span>
      <div>
        <h3 className="font-display text-lg font-bold text-black">{area.name}</h3>
        <p className="text-sm text-mid">{area.sub}</p>
      </div>
    </div>
  )

  if (area.slug) {
    return (
      <Link
        href={`/areas/${area.slug}`}
        ref={ref}
        className="fade-up flex rounded-xl border border-border bg-white p-6 transition-all hover:border-orange hover:shadow-md"
      >
        {content}
      </Link>
    )
  }

  return (
    <div
      ref={ref}
      className="fade-up flex rounded-xl border border-dashed border-border bg-white p-6 opacity-60"
    >
      {content}
    </div>
  )
}
