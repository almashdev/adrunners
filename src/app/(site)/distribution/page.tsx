import Link from 'next/link'
import { cardWhite, Page } from '@/features/site/Page'
import { meta } from '@/lib/page-meta'
import { rpc } from '@/server/db'
import { seoIndexable } from '@/server/seo-pages'
import { siteData } from '@/server/site'

const PATH = '/distribution'
export async function generateMetadata() {
  return meta({ title: 'Flyer and Door Hanger Distribution', path: PATH, noindex: (await seoIndexable()).length === 0,
    description: 'Door hanger distribution, flyer distribution and print and deliver campaigns from AdRunners. Choose a service, then your area in the GTA.' })
}

export default async function DistributionHubPage() {
  const [terms, site] = await Promise.all([rpc<Array<{ slug: string; name: string }>>('seo_terms_json'), siteData()])
  return (
    <Page tag="Distribution" title="Distribution services by area" trail={[['Home', '/'], ['Distribution']]} path={PATH}
      lead="Every service runs on the same shared neighbourhood runs, one business per industry.">
      <div className="grid gap-6 md:grid-cols-3">
        {terms.map((t) => (
          <section key={t.slug} className={cardWhite}>
            <h2 className="font-display text-xl font-extrabold text-black"><Link href={`/distribution/${t.slug}`} className="underline-offset-4 hover:underline">{t.name}</Link></h2>
            <ul className="mt-3 text-[0.9375rem] text-mid">
              {site.areas.map((a) => <li key={a.slug}><Link className="inline-flex min-h-[40px] items-center underline underline-offset-4 hover:text-black" href={`/distribution/${t.slug}/${a.slug}`}>{t.name} in {a.name}</Link></li>)}
            </ul>
          </section>
        ))}
      </div>
    </Page>
  )
}
