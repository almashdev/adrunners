import Link from 'next/link'
import { OpenRuns } from '@/features/request/OpenRuns'
import { btn, h2, Page } from '@/features/site/Page'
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
      <div className="space-y-12">
        {site.areas.map((a) => (
          <section key={a.slug} aria-labelledby={`area-${a.slug}`}>
            <h2 id={`area-${a.slug}`} className={h2}><Link href={`/areas/${a.slug}`} className="underline-offset-4 hover:underline">{a.name}</Link></h2>
            <p className="mt-2 max-w-2xl text-mid">{a.intro}</p>
            <OpenRuns area={a} />
          </section>
        ))}
      </div>
      <p className="mt-12 text-mid">Your area is not listed? We add areas often.</p>
      <Link href="/contact" className={`${btn} mt-4`}>Ask about your area</Link>
    </Page>
  )
}
