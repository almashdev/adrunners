import { VoiceEnhancer } from '@almash/kit/dictation/enhancer'
import { RowAsked } from '@almash/kit/list/tools'
import '@almash/kit/list/list.css'
import { notFound } from 'next/navigation'
import { AlertsStopped, BrowserAlerts } from '@/features/alerts/BrowserAlerts'
import { PORTAL } from '@/features/routes/model'
import { RoutePortal, StatementLink } from '@/features/routes/RoutePortal'
import { webPushKeys } from '@/integrations/push'
import { meta } from '@/lib/page-meta'
import { myRoutes } from '@/server/routes'

export const dynamic = 'force-dynamic'
export const metadata = meta({ title: 'Your Routes', description: 'Your AdRunners routes: accept a route, start it, add photos as you go and finish with your door count.', path: '/my-routes', noindex: true })

// The distributor's own page (0086), opened by the link in their email. It sits outside the site's frame on purpose: no menu,
// no chat and no tracking, so it is light on a weak connection and nothing covers the camera button.
export default async function MyRoutesPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const d = await myRoutes(token)
  if (!d) notFound()
  const publicKey = webPushKeys()?.publicKey
  return (
    <main className="portal min-h-dvh bg-cream pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto max-w-xl px-4 pb-16 pt-6">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.svg" alt="AdRunners" className="h-8 w-auto" />
        <header className="today-hero mt-5">
          <p className="today-hero__eyebrow">{PORTAL.tag}</p>
          <h1 className="today-hero__title">Hi {d.name.split(' ')[0]}</h1>
          <div className="today-hero__actions"><StatementLink token={token} /></div>
        </header>
        {publicKey && <AlertsStopped as="distributor" link={token} publicKey={publicKey} />}
        <RowAsked />
        <RoutePortal token={token} first={d} />
        {publicKey && <BrowserAlerts as="distributor" link={token} publicKey={publicKey} />}
      </div>
      <VoiceEnhancer buttonClass="min-h-[44px] rounded-lg border border-border bg-white px-3 text-sm font-semibold text-black" />
    </main>
  )
}
