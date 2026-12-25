'use client'

import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'

// Scroll reveals for the whole public site, once. The page is complete without this script: only blocks still below the
// screen when the page opens are set back (.rv-wait) and settle in when they are reached, so nothing seen first ever hides.
export const stopped = () => document.documentElement.dataset.motion === 'paused' || window.matchMedia('(prefers-reduced-motion: reduce)').matches
export function Reveals() {
  const path = usePathname()
  useEffect(() => {
    if (stopped() || !('IntersectionObserver' in window)) return
    const list = [...document.querySelectorAll<HTMLElement>('.rv')].filter((el) => el.getBoundingClientRect().top > window.innerHeight)
    const seen = new IntersectionObserver((all) => { for (const e of all) if (e.isIntersecting) { e.target.classList.remove('rv-wait'); seen.unobserve(e.target) } }, { rootMargin: '0px 0px -8% 0px' })
    for (const el of list) { el.classList.add('rv-wait'); seen.observe(el) }
    return () => { seen.disconnect(); for (const el of list) el.classList.remove('rv-wait') }
  }, [path])
  return null
}

/** A number that counts up once when it is first seen. The page carries the final number, so nothing is lost without the script. */
export function CountUp({ to, prefix = '', suffix = '' }: { to: number; prefix?: string; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const [n, setN] = useState(to)
  useEffect(() => {
    const el = ref.current
    if (!el || stopped() || !('IntersectionObserver' in window)) return
    let raf = 0
    const o = new IntersectionObserver(([e]) => {
      if (!e?.isIntersecting) return
      o.disconnect()
      const t0 = performance.now()
      const step = (t: number) => { const k = Math.min(1, (t - t0) / 900); setN(Math.round(to * (1 - (1 - k) ** 3))); if (k < 1) raf = requestAnimationFrame(step) }
      raf = requestAnimationFrame(step)
    }, { threshold: 0.6 })
    o.observe(el)
    return () => { o.disconnect(); cancelAnimationFrame(raf) }
  }, [to])
  return <span ref={ref} className="tabular-nums">{prefix}{n.toLocaleString('en-CA')}{suffix}</span>
}
