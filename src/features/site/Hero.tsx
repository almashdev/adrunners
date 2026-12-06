'use client'

import { useEffect, useRef, useState } from 'react'
import { LogoDraw } from './LogoDraw'
import { HeroStreet } from './HeroStreet'
import Link from 'next/link'

const stats = [
  { value: 50000, display: '50K+', label: 'Doors hit per campaign', suffix: '' },
  { value: 1, display: '1:1', label: 'Exclusivity per industry', suffix: '' },
  { value: 0, display: 'GTA', label: 'Coverage across the region', suffix: '' },
  { value: 2, display: '2-in-1', label: 'Print + distribute in one', suffix: '' },
]

function AnimatedStat({ stat, delay }: { stat: typeof stats[0]; delay: number }) {
  const ref = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const observer = new IntersectionObserver(
      ([entry]) => { if (entry?.isIntersecting) { setVisible(true); observer.disconnect() } },
      { threshold: 0.3 },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  return (
    <div
      ref={ref}
      className="text-center lg:text-left"
      style={{
        opacity: visible ? 1 : 0,
        transform: visible ? 'translateY(0)' : 'translateY(20px)',
        transition: `opacity 0.3s ease ${delay}ms, transform 0.3s cubic-bezier(0.22,1,0.36,1) ${delay}ms`,
      }}
    >
      <div className="font-display text-3xl font-extrabold text-white tracking-tight">
        {stat.display}
      </div>
      <div className="mt-1 text-sm text-white/50 font-medium">{stat.label}</div>
    </div>
  )
}

export function Hero() {
  const sectionRef = useRef<HTMLElement>(null)
  const glowRef = useRef<HTMLDivElement>(null)
  const [badgeVisible, setBadgeVisible] = useState(false)
  const [headlineVisible, setHeadlineVisible] = useState(false)

  // Mouse-tracking glow
  useEffect(() => {
    const section = sectionRef.current
    const glow = glowRef.current
    if (!section || !glow) return

    let rafId: number
    function onMove(e: MouseEvent) {
      cancelAnimationFrame(rafId)
      rafId = requestAnimationFrame(() => {
        const rect = section!.getBoundingClientRect()
        const x = ((e.clientX - rect.left) / rect.width) * 100
        const y = ((e.clientY - rect.top) / rect.height) * 100
        glow!.style.left = `${x}%`
        glow!.style.top = `${y}%`
      })
    }

    section.addEventListener('mousemove', onMove)
    return () => {
      section.removeEventListener('mousemove', onMove)
      cancelAnimationFrame(rafId)
    }
  }, [])

  // Staggered entrance for badge → headline
  useEffect(() => {
    const t1 = setTimeout(() => setBadgeVisible(true), 100)
    const t2 = setTimeout(() => setHeadlineVisible(true), 280)
    return () => { clearTimeout(t1); clearTimeout(t2) }
  }, [])

  return (
    <section ref={sectionRef} className="relative bg-black pt-16 overflow-hidden">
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
      />

      {/* Static corner glow */}
      <div
        className="pointer-events-none absolute -top-20 -right-20 h-[600px] w-[600px] rounded-full opacity-20"
        style={{ background: 'radial-gradient(circle, rgba(43, 146, 217,0.9) 0%, transparent 68%)' }}
      />

      {/* Mouse-tracking glow */}
      <div
        ref={glowRef}
        className="pointer-events-none absolute h-[400px] w-[400px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-0 transition-opacity duration-300 hover:opacity-100"
        style={{
          background: 'radial-gradient(circle, rgba(43, 146, 217,0.18) 0%, transparent 65%)',
          top: '30%',
          left: '70%',
          transition: 'left 0.12s ease-out, top 0.12s ease-out, opacity 0.3s',
        }}
        aria-hidden="true"
      />

      {/* Bottom fade to next section */}
      <div
        className="pointer-events-none absolute bottom-0 left-0 right-0 h-32"
        style={{ background: 'linear-gradient(to bottom, transparent, rgba(13,13,13,0.6))' }}
      />

      <div className="relative mx-auto max-w-7xl px-4 pt-14 pb-14 sm:px-6 lg:px-8 lg:pt-20">
        <div className="lg:grid lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)] lg:items-center lg:gap-10">
        <div>
        {/* Logo */}
        <div
          className="mb-8 flex justify-center lg:justify-start"
          style={{
            opacity: badgeVisible ? 1 : 0,
            transform: badgeVisible ? 'translateY(0)' : 'translateY(-12px)',
            transition: 'opacity 0.3s ease, transform 0.3s cubic-bezier(0.22,1,0.36,1)',
          }}
        >
          <LogoDraw className="h-12 w-auto" />
        </div>

        {/* Badge */}
        <div
          className="mb-8 flex justify-center lg:justify-start"
          style={{
            opacity: badgeVisible ? 1 : 0,
            transform: badgeVisible ? 'translateY(0)' : 'translateY(-12px)',
            transition: 'opacity 0.3s ease, transform 0.3s cubic-bezier(0.22,1,0.36,1)',
          }}
        >
          <div className="badge-float inline-flex items-center gap-2.5 rounded-full border border-white/15 bg-white/8 px-4 py-2 shadow-lg shadow-black/20">
            <span
              className="h-2 w-2 rounded-full bg-brand"
              style={{ animation: 'pulse-dot 2s ease-in-out infinite' }}
            />
            <span className="text-sm font-semibold text-white tracking-wide">
              Now booking GTA campaigns
            </span>
          </div>
        </div>

        {/* Headline */}
        <div
          style={{
            opacity: headlineVisible ? 1 : 0,
            transform: headlineVisible ? 'translateY(0)' : 'translateY(24px)',
            transition: 'opacity 0.3s ease, transform 0.3s cubic-bezier(0.22,1,0.36,1)',
          }}
        >
          <h1 className="max-w-4xl text-center font-display text-4xl font-extrabold leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-left lg:text-6xl xl:text-7xl">
            Door Hanger Campaigns That{' '}
            <span className="relative inline-block text-brand">
              Generate
              <span
                className="absolute -inset-x-2 -inset-y-1 rounded-lg opacity-20 blur-xl"
                style={{ background: 'rgba(43, 146, 217,0.8)' }}
                aria-hidden="true"
              />
            </span>{' '}
            Local Customers
          </h1>

          {/* Subheadline */}
          <p className="mt-6 max-w-2xl text-center text-lg leading-relaxed text-white/60 lg:text-left font-medium">
            High-quality printing and reliable neighbourhood distribution, done
            for you. We put your business in front of real households in the areas
            you want to grow.
          </p>

          {/* CTAs */}
          <div className="mt-10 flex flex-col items-center gap-4 sm:flex-row lg:justify-start">
            <Link
              href="/contact"
              className="btn btn--primary btn-shimmer group relative rounded-xl bg-brand-dark px-8 py-4 text-base font-semibold
                text-white transition-all duration-200 hover:bg-brand-deep
                hover:shadow-xl hover:shadow-brand/30 hover:-translate-y-0.5
                active:translate-y-0 active:shadow-none"
            >
              Start a Campaign
              <span className="ml-2 inline-block transition-transform duration-150 group-hover:translate-x-1" aria-hidden="true">→</span>
            </Link>
            <Link
              href="#how-it-works"
              className="group rounded-xl border border-white/20 px-8 py-4 text-base font-semibold
                text-white transition-all duration-200 hover:border-white/50 hover:bg-white/8
                hover:-translate-y-0.5"
            >
              See How It Works
              <span className="ml-2 inline-block opacity-60 transition-all duration-150 group-hover:opacity-100 group-hover:translate-x-1" aria-hidden="true">↓</span>
            </Link>
          </div>
        </div>

        </div>
        <HeroStreet />
        </div>

        {/* Stats row */}
        <div className="mt-16 border-t border-white/10 pt-10">
          <div className="grid grid-cols-2 gap-8 lg:grid-cols-4">
            {stats.map((stat, i) => (
              <AnimatedStat key={stat.display} stat={stat} delay={i * 40} />
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
