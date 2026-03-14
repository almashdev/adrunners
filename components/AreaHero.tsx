import Link from 'next/link'
import type { Area } from '@/lib/areas'

interface AreaHeroProps {
  area: Area
}

export function AreaHero({ area }: AreaHeroProps) {
  return (
    <section className="bg-black pt-32 pb-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <span className="text-4xl">{area.icon}</span>
        <h1 className="mt-4 font-display text-4xl font-extrabold text-white sm:text-5xl">
          {area.headline}
        </h1>
        <p className="mt-6 max-w-2xl text-lg leading-relaxed text-white/60">
          {area.intro}
        </p>
        <Link
          href="/contact"
          className="mt-8 inline-flex items-center gap-2 rounded-lg bg-orange px-8 py-4 font-semibold text-white transition-colors hover:bg-orange-dark"
        >
          Start a Campaign <span aria-hidden="true">→</span>
        </Link>
      </div>
    </section>
  )
}
