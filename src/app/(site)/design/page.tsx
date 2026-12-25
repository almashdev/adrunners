import { Designer, type OpenRequest } from '@/features/design/Designer'
import { Footer } from '@/features/site/Footer'
import { PageJsonLd } from '@/features/site/JsonLd'
import { Navbar } from '@/features/site/Navbar'
import { meta } from '@/lib/page-meta'
import { ownAddress } from '@/lib/site-types'
import { currentAccount } from '@/server/account'
import { siteData } from '@/server/site'

const PATH = '/design'
export const metadata = meta({ title: 'Design Your Own Door Hanger, Free', path: PATH,
  description: 'Make a print-ready door hanger or flyer in minutes. Pick your trade, change the words, add your logo and download the print file. Free, no account.' })

// Works without an account. Signed in, the requests that still need artwork are offered as places to put the design.
export default async function DesignPage() {
  const [account, site] = await Promise.all([currentAccount().catch(() => null), siteData()])
  const open: OpenRequest[] = (account?.bookings ?? []).filter((b) => !b.own_prints && b.artwork_status !== 'approved' && !['printed', 'delivered', 'cancelled'].includes(b.status)).map((b) => ({ number: b.number, token: b.token, area: b.area }))
  return (
    <main>
      <Navbar />
      <PageJsonLd trail={[['Home', '/'], ['Design your hanger']]} path={PATH} />
      <section className="bg-cream pb-16 pt-24 sm:pt-28"><div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8"><Designer requests={open} counted={!!ownAddress(site)} /></div></section>
      <Footer />
    </main>
  )
}
