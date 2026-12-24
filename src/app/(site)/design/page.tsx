import { Designer, type OpenRequest } from '@/features/design/Designer'
import { Footer } from '@/features/site/Footer'
import { PageJsonLd } from '@/features/site/JsonLd'
import { Navbar } from '@/features/site/Navbar'
import { meta } from '@/lib/page-meta'
import { currentAccount } from '@/server/account'

const PATH = '/design'
export const metadata = meta({ title: 'Design Your Own Door Hanger, Free', path: PATH,
  description: 'Make a print-ready door hanger or flyer in your browser. Pick a layout for your trade, add your offer, logo and QR code, and download the print file. No account needed.' })

// Works without an account. Signed in, the requests that still need artwork are offered as places to put the design.
export default async function DesignPage() {
  const account = await currentAccount().catch(() => null)
  const open: OpenRequest[] = (account?.bookings ?? []).filter((b) => b.artwork_status !== 'approved' && !['printed', 'delivered', 'cancelled'].includes(b.status)).map((b) => ({ number: b.number, token: b.token, area: b.area }))
  return (
    <main>
      <Navbar />
      <PageJsonLd trail={[['Home', '/'], ['Design your hanger']]} path={PATH} />
      <section className="bg-cream pb-16 pt-24 sm:pt-28"><div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8"><Designer requests={open} /></div></section>
      <Footer />
    </main>
  )
}
