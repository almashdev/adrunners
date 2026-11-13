'use client'

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { takeWaitingTracks, type TrackDetail } from '@almash/kit/track/emit'

// The first-party beacon (replaces the third-party analytics the old site loaded). One small POST per page view and
// per signal, to this site's own /api/t. No cookie.
function send(t: TrackDetail, path: string, first: boolean) {
  const u: Record<string, string> = {}
  if (first) new URLSearchParams(window.location.search).forEach((v, k) => { if (k.startsWith('utm_')) u[k] = v })
  const body = JSON.stringify({ k: t.k, p: path, d: t.d, r: first && document.referrer && !document.referrer.startsWith(window.location.origin) ? document.referrer : undefined, u })
  if (!navigator.sendBeacon?.('/api/t', new Blob([body], { type: 'application/json' }))) void fetch('/api/t', { method: 'POST', body, headers: { 'content-type': 'application/json' }, keepalive: true }).catch(() => undefined)
}

export function Beacon() {
  const path = usePathname()
  useEffect(() => { send({ k: 'page' }, path, true) }, [path])
  useEffect(() => {
    const on = (e: Event) => send((e as CustomEvent<TrackDetail>).detail, window.location.pathname, false)
    for (const t of takeWaitingTracks()) send(t, window.location.pathname, false)
    window.addEventListener('almash:track', on)
    return () => window.removeEventListener('almash:track', on)
  }, [])
  return null
}
