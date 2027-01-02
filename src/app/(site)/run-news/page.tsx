import Link from 'next/link'
import { RunNewsForm } from '@/features/run-news/RunNewsForm'
import { card, Page } from '@/features/site/Page'
import { meta } from '@/lib/page-meta'
import { siteDataFresh } from '@/server/site'

export const dynamic = 'force-dynamic'
export const metadata = meta({ title: 'New run dates by email', description: 'Pick your areas and we email you when a new delivery run or a new area opens. One email at most a day, and one link stops them.', path: '/run-news', noindex: true })

// Ask to hear about new run dates (0212). Until an Admin switches it on, the page says how to ask us instead.
export default async function RunNewsPage({ searchParams }: { searchParams: Promise<{ area?: string }> }) {
  const [site, { area }] = await Promise.all([siteDataFresh(), searchParams])
  return (
    <Page tag="Run dates" title="New run dates by email" trail={[['Home', '/'], ['Areas', '/areas'], ['New dates']]} path="/run-news" lead="Pick your areas. We email you when a new date opens there, so your industry is still open when you ask.">
      <div className={`${card} max-w-2xl`}>{site.settings.run_news_open === true ? <RunNewsForm areas={site.areas} start={{ areas: site.areas.filter((a) => a.slug === area).map((a) => a.slug), new_areas: false }} />
        : <p className="text-base text-black">These emails are not open yet. <Link href="/contact" className="font-semibold text-brand-dark underline underline-offset-4">Write to us</Link> and we tell you the next dates.</p>}</div>
    </Page>
  )
}
