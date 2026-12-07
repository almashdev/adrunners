'use client'

import Link from 'next/link'
import { useFadeUp } from '@/features/site/hooks/useFadeUp'
import { WEB_SUPPORT as W } from './home-copy'

const bulletPoints = W.points

export function WebSupport() {
  const ref = useFadeUp()

  return (
    <section className="bg-cream py-20 lg:py-28">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div
          ref={ref}
          className="fade-up grid grid-cols-1 items-center gap-12 rounded-2xl border border-border bg-white p-8 lg:grid-cols-2 lg:p-12
            transition-shadow duration-300 hover:shadow-xl hover:shadow-black/5"
        >
          {/* Left */}
          <div>
            <span className="inline-block rounded-full bg-brand-light px-3 py-1 text-xs font-bold uppercase tracking-widest text-brand-dark">
              {W.tag}
            </span>
            <h2 className="mt-4 font-display text-2xl font-extrabold tracking-tight text-black sm:text-3xl">
              {W.title}
            </h2>
            <p className="mt-4 leading-relaxed text-mid">
              {W.lead}
            </p>

            {/* Bullet list */}
            <ul className="mt-6 space-y-3">
              {bulletPoints.map((point) => (
                <li key={point} className="flex items-start gap-2.5 group">
                  <span className="mt-0.5 text-brand font-bold transition-transform duration-150 group-hover:translate-x-0.5">→</span>
                  <span className="text-sm font-medium text-black/80">{point}</span>
                </li>
              ))}
            </ul>

            <Link
              href="/contact"
              className="btn btn--primary btn-shimmer mt-8 inline-flex items-center gap-2 rounded-xl border-2 border-black px-6 py-3
                font-semibold text-black transition-all duration-200 hover:bg-black hover:text-white hover:-translate-y-0.5"
            >
              {W.cta} <span aria-hidden="true">→</span>
            </Link>
          </div>

          {/* Right */}
          <div className="rounded-xl bg-cream p-8 border border-border/50">
            <p className="font-display font-semibold text-black text-lg">
              {W.side[0]}
            </p>
            <p className="mt-3 leading-relaxed text-black/65">
              {W.side[1]}
            </p>
            <p className="mt-4 text-sm text-mid leading-relaxed">
              {W.side[2]}
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}
