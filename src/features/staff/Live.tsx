'use client'

import { useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'

// Live updates without a reload: ask for the topic versions every few seconds (slower in a hidden tab) and refresh
// the page data when any of this screen's topics moved.
export function Live({ topics }: { topics: string[] }) {
  const router = useRouter()
  const seen = useRef<Record<string, number> | null>(null)
  const key = topics.join(',')
  useEffect(() => {
    let stop = false
    let timer: ReturnType<typeof setTimeout>
    const tick = async () => {
      if (stop) return
      if (document.visibilityState === 'visible') {
        try {
          const r = await fetch('/api/staff/live', { cache: 'no-store' })
          if (document.querySelector('[data-testid="error-panel"]')) { timer = setTimeout(tick, 2000); return } // CarmaCars ddfd7354: a failing page is not sent back to a busy server every tick
          if (r.status === 401) { window.location.replace(new URL(`/sso/start?next=${encodeURIComponent(window.location.pathname)}`, window.location.origin)); return }
          const { versions } = (await r.json()) as { versions: Record<string, number> }
          const mine = Object.fromEntries(key.split(',').map((t) => [t, versions[t] ?? 0]))
          if (seen.current && Object.keys(mine).some((t) => mine[t] !== seen.current![t])) router.refresh()
          seen.current = mine
        } catch { /* the next tick tries again */ }
      }
      timer = setTimeout(tick, 2000)
    }
    timer = setTimeout(tick, 1500)
    return () => { stop = true; clearTimeout(timer) }
  }, [key, router])
  return null
}
