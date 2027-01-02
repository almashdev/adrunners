import { notFound } from 'next/navigation'
import { RunNewsForm } from '@/features/run-news/RunNewsForm'
import { card, Page } from '@/features/site/Page'
import { meta } from '@/lib/page-meta'
import { runNewsPage } from '@/server/run-news'
import { siteDataFresh } from '@/server/site'

export const dynamic = 'force-dynamic'
export const metadata = meta({ title: 'Your emails about new dates', description: 'Confirm, change or stop the emails you asked for about new AdRunners run dates and new areas.', path: '/run-news', noindex: true })

// Opened from our emails. Opening it changes nothing (mail scanners open links): the buttons do.
export default async function RunNewsLinkPage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params, [n, site] = await Promise.all([runNewsPage(key), siteDataFresh()])
  if (!n) notFound()
  return (
    <Page tag="Run dates" title={n.state === 'asked' ? 'Is this right?' : n.state === 'on' ? 'You hear about new dates' : 'These emails are off'} trail={[['Home', '/'], ['New dates']]} path="/run-news">
      <div className={`${card} max-w-2xl`}><p className="mb-4 break-words text-base text-mid">{n.state === 'asked' ? `Press Confirm, and we write to ${n.email} when something new opens.` : n.state === 'on' ? `We write to ${n.email} when something new opens, at most once a day.` : `Nothing goes to ${n.email}. Pick your areas to start.`}</p>
        <RunNewsForm areas={site.areas} start={{ areas: n.areas, new_areas: n.new_areas }} link={{ key, state: n.state, on: n.on }} /></div>
    </Page>
  )
}
