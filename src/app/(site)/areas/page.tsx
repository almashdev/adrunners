import Link from 'next/link'
import { OpenRuns } from '@/features/request/OpenRuns'
import { RunNewsLink } from '@/features/run-news/RunNewsLink'
import { Page } from '@/features/site/Page'
import { Arrow, btn, h2, TextLink } from '@/features/site/Parts'
import { meta } from '@/lib/page-meta'
import { siteData } from '@/server/site'

const PATH = '/areas'
export const metadata = meta({ title: 'Areas We Deliver To in the GTA', path: PATH,
  description: 'See every area AdRunners delivers door hangers and flyers to in the Greater Toronto Area, with the next run dates and the slots still open.' })

export default async function AreasPage() {
  const site = await siteData()
  return (
    <Page tag="Coverage" title="Areas and open slots" trail={[['Home', '/'], ['Areas']]} path={PATH}
      lead="Each area has one shared run a month. Each run takes one business per industry, so your offer is the only one of its kind at the door.">
      <nav aria-label="Areas on this page" className="-mt-2 mb-8 flex flex-wrap gap-2">{site.areas.map((a) => <a key={a.slug} href={`#${a.slug}`} className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-black/15 bg-white px-4 font-semibold text-black hover:border-black/50">{a.name}<span className="text-sm font-medium text-mid">{a.runs.filter((r) => r.open_slots > 0).length} open</span></a>)}</nav>
      <div className="space-y-6">
        {site.areas.map((a) => (
          <section key={a.slug} id={a.slug} aria-labelledby={`area-${a.slug}`} className="rv scroll-mt-20 rounded-3xl bg-cream p-5 sm:p-8">
            <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
              <div className="min-w-0 max-w-3xl"><h2 id={`area-${a.slug}`} className={h2}><Link href={`/areas/${a.slug}`} className="underline-offset-4 hover:underline">{a.name}</Link></h2>
                <p className="mt-2 leading-relaxed text-mid">{a.intro}</p></div>
              <TextLink href={`/areas/${a.slug}`}>More about {a.name}</TextLink>
            </div>
            <OpenRuns area={a} trades={site.industries} />
          </section>
        ))}
      </div>
      <RunNewsLink site={site} />
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-black p-6 text-white sm:p-8"><p className="font-display text-xl font-bold">Your area is not listed? We add areas often.</p><Link href="/contact" className={btn}>Ask about your area<Arrow /></Link></div>
    </Page>
  )
}
