'use client'

import Link from 'next/link'
import { useFadeUp } from '@/features/site/hooks/useFadeUp'

const features = [
  {
    icon: '🖨️',
    title: 'Print + Distribution in One',
    body: 'No coordinating between vendors. We run both, keeping your campaign tight and accountable.',
  },
  {
    icon: '📍',
    title: 'Targeted Neighbourhood Reach',
    body: "Your campaign hits the streets where your customers actually live. Not blanket drops.",
  },
  {
    icon: '👁️',
    title: 'Physical Advertising Gets Seen',
    body: "Door hangers don't get blocked, muted, or scrolled past. They land directly in hand at the front door.",
  },
  {
    icon: '⚡',
    title: 'Fast Turnaround',
    body: 'We control every step, so we move fast.',
  },
]

const staggerClasses = ['stagger-1', 'stagger-2', 'stagger-3', 'stagger-4']

export function WhyAdRunners() {
  const headerRef = useFadeUp()

  return (
    <section id="why-adrunners" className="bg-white py-20 lg:py-28">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-16 lg:grid-cols-2">
          {/* Left - Feature list */}
          <div>
            <div ref={headerRef} className="fade-up mb-10">
              <span className="section-tag">Why AdRunners</span>
              <h2 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-black sm:text-4xl">
                The simplest path to local leads.
              </h2>
              <div className="mt-4 h-[3px] w-12 rounded-full bg-brand" />
            </div>

            <div className="space-y-0">
              {features.map((feature, index) => (
                <FeatureItem
                  key={feature.title}
                  feature={feature}
                  isLast={index === features.length - 1}
                  stagger={staggerClasses[index] ?? ""}
                />
              ))}
            </div>
          </div>

          {/* Right - Exclusivity card */}
          <div className="lg:sticky lg:top-[100px] lg:self-start">
            <ExclusivityCard />
          </div>
        </div>
      </div>
    </section>
  )
}

function FeatureItem({
  feature,
  isLast,
  stagger,
}: {
  feature: { icon: string; title: string; body: string }
  isLast: boolean
  stagger: string
}) {
  const ref = useFadeUp()

  return (
    <div
      ref={ref}
      className={`fade-up fade-left ${stagger} group flex gap-4 ${
        !isLast ? 'border-b border-border pb-7 mb-7' : ''
      }`}
    >
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-light text-xl transition-transform duration-200 group-hover:scale-110">
        {feature.icon}
      </div>
      <div>
        <h3 className="font-display text-[1.05rem] font-bold text-black">
          {feature.title}
        </h3>
        <p className="mt-1.5 text-sm leading-relaxed text-mid">{feature.body}</p>
      </div>
    </div>
  )
}

function ExclusivityCard() {
  const ref = useFadeUp()

  return (
    <div
      ref={ref}
      className="fade-right scale-in rounded-2xl bg-black p-8 lg:p-10 relative overflow-hidden"
    >
      {/* Subtle glow inside card */}
      <div
        className="pointer-events-none absolute -top-20 -right-20 h-48 w-48 rounded-full opacity-30"
        style={{ background: 'radial-gradient(circle, rgba(43, 146, 217,0.7) 0%, transparent 70%)' }}
        aria-hidden="true"
      />

      <h3 className="relative font-display text-xl font-bold text-white leading-snug">
        🔒 Industry Exclusivity:{' '}
        <span className="text-brand">Your Competitive Edge</span>
      </h3>
      <p className="relative mt-4 leading-relaxed text-white/60">
        Only one business per industry is allowed in any shared campaign drop.
        If you&apos;re a plumber, no other plumber runs with you in that zone.
      </p>

      {/* Badge rows */}
      <div className="relative mt-6 space-y-3">
        <div className="flex items-start gap-3 rounded-xl border border-brand/30 bg-brand/12 p-4 transition-colors hover:bg-brand/18">
          <span className="mt-0.5 text-base text-brand font-bold">✓</span>
          <p className="text-sm text-white/80">
            Zero head-to-head competition. Your category, your campaign, your
            customers.
          </p>
        </div>
        <div className="flex items-start gap-3 rounded-xl border border-brand/30 bg-brand/12 p-4 transition-colors hover:bg-brand/18">
          <span className="mt-0.5 text-base">🏆</span>
          <p className="text-sm text-white/80">
            Spots fill fast. Once your industry is claimed in an area, no one
            else can join that drop.
          </p>
        </div>
      </div>

      {/* CTA */}
      <Link
        href="/contact"
        className="btn btn--primary btn-shimmer relative mt-6 flex w-full items-center justify-center gap-2 rounded-xl
          bg-brand-dark px-6 py-4 font-semibold text-white transition-all duration-200
          hover:bg-brand-deep hover:shadow-xl hover:shadow-brand/30 hover:-translate-y-0.5"
      >
        Lock In Your Spot <span aria-hidden="true">→</span>
      </Link>
    </div>
  )
}
