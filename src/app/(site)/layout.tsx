import { Beacon } from '@/features/site/Beacon'
import { GamePopup } from '@/features/games/GamePopup'
import { SiteJsonLd } from '@/features/site/JsonLd'
import { SiteProvider } from '@/features/site/SiteContext'
import { siteData } from '@/server/site'

// The public site reads its data (areas, runs, rate card, public settings) from the database on each request, through
// a five minute shared copy. Nothing is read at build time, so a build never waits on the database.
export const dynamic = 'force-dynamic'

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const site = await siteData()
  return (
    <SiteProvider site={site} turnstileKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? ''}>
      <SiteJsonLd site={site} />
      {children}
      <Beacon />
      <GamePopup />
    </SiteProvider>
  )
}
