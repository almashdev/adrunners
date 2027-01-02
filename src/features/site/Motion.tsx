'use client'

import { usePathname } from 'next/navigation'
import { useEffect } from 'react'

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
