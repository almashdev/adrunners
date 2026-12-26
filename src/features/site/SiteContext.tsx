'use client'

import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { rateCard, type RateCard } from '@/lib/pricing'
import type { SiteData } from '@/lib/site-types'

// The public site's data (areas, runs, rate card, public settings), read once on the server and shared with the
// client components that need it.
// `me` is the signed-in advertiser's own contact, so no form asks for what the account knows (REQ-135).
export interface Me { name: string; business: string; email: string; phone: string }
const NOBODY: Me = { name: '', business: '', email: '', phone: '' }
const Ctx = createContext<{ site: SiteData; card: RateCard; me: Me } | null>(null)

export function SiteProvider({ site, me, children }: { site: SiteData; me?: Me | null; children: ReactNode }) {
  const above = useContext(Ctx)?.me ?? NOBODY, who = me ?? above
  const value = useMemo(() => ({ site, card: rateCard(site), me: who }), [site, who])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
export function useSite() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useSite needs SiteProvider')
  return v
}
