'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import type { SiteArea } from '@/lib/site-types'

interface AreaHeroProps {
  area: SiteArea
}

export function AreaHero({ area }: AreaHeroProps) {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const t = setTimeout(() => setVisible(true), 80)
    return () => clearTimeout(t)
  }, [])

  return (
    <section className="relative bg-black pt-32 pb-20 overflow-hidden">
      {/* Line grid overlay */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage: `
            linear-gradient(rgba(255,255,255,0.04) 1px, transparent 1px),
            linear-gradient(90deg, rgba(255,255,255,0.04) 1px, transparent 1px)
          `,
          backgroundSize: '60px 60px',
        }}
        aria-hidden="true"
      />

      {/* Radial glow */}
      <div
        className="pointer-events-none absolute -top-20 -right-20 h-[500px] w-[500px] rounded-full opacity-20"
        style={{ background: 'radial-gradient(circle, rgba(43,146,217,0.9) 0%, transparent 65%)' }}
        aria-hidden="true"
      />

      {/* Bottom fade */}
      <div
        className="pointer-events-none absolute bottom-0 left-0 right-0 h-24"
        style={{ background: 'linear-gradient(to bottom, transparent, rgba(13,13,13,0.5))' }}
        aria-hidden="true"
      />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div
          style={{
            opacity: visible ? 1 : 0,
            transform: visible ? 'translateY(0)' : 'translateY(20px)',
            transition: 'opacity 0.3s ease, transform 0.3s cubic-bezier(0.22,1,0.36,1)',
          }}
        >
          <div className="mb-4 flex items-center gap-3">
            <span className="text-4xl">{area.icon}</span>
            <span className="section-tag text-white/50">{area.name}</span>
          </div>

          <h1 className="max-w-3xl font-display text-4xl font-extrabold leading-tight tracking-tight text-white sm:text-5xl">
            {area.headline}
          </h1>

          <div className="mt-4 h-[3px] w-12 rounded-full bg-brand" />

          <p className="mt-6 max-w-2xl text-lg leading-relaxed text-white/60 font-medium">
            {area.intro}
          </p>

          <Link
            href="/contact"
            className="btn btn--primary btn-shimmer mt-8 inline-flex items-center gap-2 rounded-xl bg-brand-dark px-8 py-4
              font-semibold text-white transition-all duration-200 hover:bg-brand-deep
              hover:shadow-xl hover:shadow-brand/30 hover:-translate-y-0.5 group"
          >
            Start a Campaign
            <span className="transition-transform duration-150 group-hover:translate-x-1" aria-hidden="true">→</span>
          </Link>
        </div>
      </div>
    </section>
  )
}
