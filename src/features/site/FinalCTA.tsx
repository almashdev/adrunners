'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useFadeUp } from '@/features/site/hooks/useFadeUp'

export function FinalCTA() {
  const contentRef = useFadeUp()

  return (
    <section className="relative bg-black py-28 overflow-hidden">
      {/* Animated radial glow */}
      <div
        className="pointer-events-none absolute left-1/2 top-1/2 h-[600px] w-[600px] -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{
          background: 'radial-gradient(circle, rgba(43, 146, 217,0.55) 0%, transparent 60%)',
          animation: 'pulse-dot 4s ease-in-out infinite',
        }}
        aria-hidden="true"
      />

      {/* Grid overlay */}
      <div
        className="pointer-events-none absolute inset-0 opacity-30"
        style={{
          backgroundImage: `
            linear-gradient(rgba(255,255,255,0.03) 1px, transparent 1px),
            linear-gradient(90deg, rgba(255,255,255,0.03) 1px, transparent 1px)
          `,
          backgroundSize: '50px 50px',
        }}
        aria-hidden="true"
      />

      <div
        ref={contentRef}
        className="fade-up relative mx-auto max-w-3xl px-4 text-center sm:px-6 lg:px-8"
      >
        <div className="mb-6 flex justify-center">
          <Image
            src="/logo-white.svg"
            alt="AdRunners"
            width={200}
            height={48}
            className="h-10 w-auto object-contain opacity-90"
          />
        </div>
        <span className="section-tag text-white/40">Ready to grow?</span>
        <h2 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl lg:text-5xl">
          Get in the Next Door Hanger Campaign
        </h2>
        <p className="mx-auto mt-6 max-w-xl text-lg leading-relaxed text-white/50 font-medium">
          Reach the right neighbourhoods with a done-for-you print and
          distribution campaign. Slots are limited per area.
        </p>

        <div className="mt-10 flex flex-col items-center justify-center gap-4 sm:flex-row">
          <Link
            href="/contact"
            className="btn btn--primary btn-shimmer group rounded-xl bg-brand-dark px-8 py-4 font-semibold text-white
              transition-all duration-200 hover:bg-brand-deep hover:shadow-xl hover:shadow-brand/30
              hover:-translate-y-0.5"
          >
            Contact AdRunners
            <span className="ml-2 inline-block transition-transform duration-150 group-hover:translate-x-1" aria-hidden="true">→</span>
          </Link>
          <Link
            href="#calculator"
            className="group rounded-xl border border-white/20 px-8 py-4 font-semibold text-white
              transition-all duration-200 hover:border-white/50 hover:bg-white/8 hover:-translate-y-0.5"
          >
            Get an Estimate
          </Link>
        </div>
      </div>
    </section>
  )
}
