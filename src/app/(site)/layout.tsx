import { ChatWidget } from '@almash/kit/chat/widget'
import { ActionBar } from '@/features/site/ActionBar'
import { Beacon } from '@/features/site/Beacon'
import { CookieNotice } from '@/features/site/CookieNotice'
import { Lens } from '@/features/site/Lens'
import { GamePopup } from '@/features/games/GamePopup'
import { SiteJsonLd } from '@/features/site/JsonLd'
import { Reveals } from '@/features/site/Motion'
import { SiteProvider } from '@/features/site/SiteContext'
import { UnsentForms } from '@/features/site/UnsentForms'
import { currentAccount } from '@/server/account'
import { siteData } from '@/server/site'
import { setting } from '@/lib/site-types'

// The public site reads its data (areas, runs, rate card, public settings) from the database on each request, through
// a five minute shared copy. Nothing is read at build time, so a build never waits on the database.
export const dynamic = 'force-dynamic'

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [site, a] = await Promise.all([siteData(), currentAccount().catch(() => null)])   // no account cookie: nothing is read
  return (
    <SiteProvider site={site} me={a && { name: a.name ?? '', business: a.business_name ?? '', email: a.email ?? '', phone: a.phone ?? '' }}>
      <SiteJsonLd site={site} />
      <UnsentForms />
      {children}
      <Reveals />
      <ActionBar />
      <Beacon />
      <CookieNotice />
      <Lens />
      <GamePopup />
      <ChatWidget brand="AdRunners" endpoint="/api/chat" storageKey="adr_chat" placeholder="Write a message" emailOnly={!setting(site, 'phone')} />
    </SiteProvider>
  )
}
