'use client'

import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { rateCard, type RateCard } from '@/lib/pricing'
import type { SiteData } from '@/lib/site-types'

// The public site's data (areas, runs, rate card, public settings), read once on the server and shared with the
// client components that need it.
const Ctx = createContext<{ site: SiteData; card: RateCard; turnstileKey: string } | null>(null)

export function SiteProvider({ site, turnstileKey, children }: { site: SiteData; turnstileKey: string; children: ReactNode }) {
  const value = useMemo(() => ({ site, card: rateCard(site), turnstileKey }), [site, turnstileKey])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
export function useSite() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useSite needs SiteProvider')
  return v
}
