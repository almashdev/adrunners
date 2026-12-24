import '@almash/kit/learn/learn.css'
import { notFound } from 'next/navigation'
import { Page } from '@/features/site/Page'
import { learn } from '@/features/learn/server'
import { meta } from '@/lib/page-meta'

const PATH = '/guide'
export const dynamic = 'force-dynamic'
export const metadata = meta({ title: 'Advertiser Guide to Door Hanger Campaigns', path: PATH,
  description: 'Step by step for advertisers: request a slot on a run, send your artwork, confirm the price and follow your campaign from your AdRunners account.' })

export default async function GuidePage() {
  const g = await learn.publicGuide('advertiser').catch(() => null)
  if (!g) notFound()
  return (
    <Page tag="Guide" title={g.title} lead={g.blurb || undefined} trail={[['Home', '/'], ['Advertiser guide']]} path={PATH}>
      <div className="lr guide-cols">
        <nav className="lr-toc" aria-label="Contents"><h2 className="lr-h3">Contents</h2><ol>{g.sections.map((s) => <li key={s.slug}><a href={`#${s.slug}`}>{s.title}</a></li>)}</ol></nav>
        {g.sections.map((s) => (
          <section key={s.slug} id={s.slug} className="lr-card lr-guide">
            <h2 className="lr-h2">{s.title}</h2>
            {s.blurb ? <p className="lr-muted">{s.blurb}</p> : null}
            {/* the HTML is made by the kit's guide Markdown, which escapes everything the author typed */}
            <div className="gd" dangerouslySetInnerHTML={{ __html: s.html }} />
          </section>
        ))}
      </div>
    </Page>
  )
}
