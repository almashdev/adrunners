import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { cardWhite, Page } from '@/features/site/Page'
import { DateTile } from '@/features/site/Parts'
import { meta } from '@/lib/page-meta'
import { perThousand } from '@/lib/pricing'
import { rpc } from '@/server/db'
import { seoIndexable } from '@/server/seo-pages'
import { siteData } from '@/server/site'

type Term = { slug: string; name: string; noun: string }
type Props = { params: Promise<{ service: string }> }
const find = async (slug: string) => (await rpc<Term[]>('seo_terms_json')).find((t) => t.slug === slug)

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await find((await params).service)
  if (!t) return { robots: { index: false, follow: true } }
  return meta({ title: `${t.name} in the GTA`, path: `/distribution/${t.slug}`,
    description: `${t.name} by AdRunners across the Greater Toronto Area. Pick your area to see the next run date, the slots open and the price per 1,000 doors.` })
}

export default async function ServiceHubPage({ params }: Props) {
  const t = await find((await params).service)
  if (!t) notFound()
  const [site, listed] = await Promise.all([siteData(), seoIndexable().catch(() => [])])
  const price = perThousand(site)
  const base = `/distribution/${t.slug}/`, own = new Set(site.areas.map((a) => base + a.slug)), more = listed.filter((x) => x.path.startsWith(base) && !own.has(x.path))
  return (
    <Page tag="Distribution" title={`${t.name} in the GTA`} path={`/distribution/${t.slug}`} trail={[['Home', '/'], ['Distribution', '/distribution'], [t.name]]}
      lead={`Choose an area to see when your ${t.noun} can go out and how many slots are open.`}>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {site.areas.map((a) => (
          <li key={a.slug} className={`lift relative flex items-center gap-4 ${cardWhite}`}>{a.runs[0] && <DateTile iso={a.runs[0].run_date} />}<div className="min-w-0">
            <Link href={`/distribution/${t.slug}/${a.slug}`} className="font-display text-lg font-bold text-black underline-offset-4 after:absolute after:inset-0 hover:underline">{t.name} in {a.name}</Link>
            <p className="mt-1 text-sm text-mid">Delivery alone {price(a.name)} per 1,000 doors. {a.runs[0] ? `${a.runs[0].open_slots} slots open on the next run` : 'Ask for the next run date'}</p></div>
          </li>
        ))}
      </ul>
      {more.length > 0 && (
        <nav aria-label="More places" className="mt-12">
          <h2 className="font-display text-lg font-bold text-black">More places</h2>
          <ul className="mt-2 grid text-mid sm:grid-cols-2 lg:grid-cols-3 [&_a]:inline-flex [&_a]:min-h-[40px] [&_a]:items-center">
            {more.map((x) => <li key={x.path}><Link className="underline underline-offset-2" href={x.path} prefetch={false}>{t.name} in {x.place}</Link></li>)}
          </ul>
        </nav>
      )}
    </Page>
  )
}
