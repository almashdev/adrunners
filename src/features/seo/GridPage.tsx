import Link from 'next/link'
import { faq } from '@almash/kit/seo'
import { VizBoard } from '@almash/kit/seo-viz'
import '@almash/kit/seo-viz/viz.css'
import '@almash/kit/seo-viz/viz-standalone.css'
import { boardForPath } from '@/lib/seo-grid/board'
import { siteData } from '@/server/site'
import { btn, card, h2, Page } from '@/features/site/Page'
import type { GridPage as GridData } from '@/lib/seo-grid/engine'

// One page of the SEO grid (REQ-071). Every sentence comes from the dimension tables and the place data; see src/lib/seo-grid.
export async function GridView({ page, tag = 'Ads and delivery' }: { page: GridData; tag?: string }) {
  const site = await siteData().catch(() => null)
  const board = boardForPath(page.path, site)
  return (
    <Page tag={tag} title={page.h1} lead={page.lead} trail={page.trail} path={page.path} nodes={[page.faqs.length >= 3 ? faq(page.faqs) : null]}>
      <p className="mb-10"><Link href={page.cta.href} className={btn}>{page.cta.label}</Link></p>
      {board && <VizBoard sections={board.sections} />}
      {page.table && (
        <div className="mb-12 overflow-x-auto">
          <table className="w-full border border-border text-left"><caption className="mb-2 text-left font-semibold text-black">{page.table.caption}</caption>
            <thead><tr>{page.table.head.map((h, i) => <th key={`${h}${i}`} className="border-b border-border p-3 text-sm text-mid">{h}</th>)}</tr></thead>
            <tbody>{page.table.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={`border-b border-border p-3 ${j === 0 ? 'font-medium text-black' : 'text-mid'}`}>{c}</td>)}</tr>)}</tbody></table>
        </div>
      )}
      <div className="grid gap-6 md:grid-cols-2">
        {page.sections.map((s) => (
          <section key={s.h} className={card}><h2 className={h2}>{s.h}</h2>
            {s.p?.map((t) => <p key={t} className="mt-3 text-mid">{t}</p>)}
            {s.ul && <ul className="mt-3 list-disc space-y-1 pl-5 text-mid">{s.ul.map((t) => <li key={t}>{t}</li>)}</ul>}
          </section>
        ))}
      </div>
      {page.faqs.length > 0 && (
        <section className="mt-12 max-w-3xl"><h2 className={h2}>Questions</h2>
          {page.faqs.map((x) => <div key={x.question} className="border-b border-border py-4"><h3 className="font-semibold text-black">{x.question}</h3><p className="mt-1 text-mid">{x.answer}</p></div>)}
        </section>
      )}
      {page.links.map((g) => (
        <section key={g.title} className="mt-10"><h2 className="font-display text-xl font-extrabold text-black">{g.title}</h2>
          <ul className="mt-3 grid gap-2 md:grid-cols-2">{g.links.map((l) => <li key={l.href}><Link href={l.href} className="underline underline-offset-2 hover:text-brand-dark">{l.label}</Link></li>)}</ul>
        </section>
      ))}
      {page.credit && <p className="mt-10 text-xs text-mid">{page.credit}</p>}
      {board && board.sources.length > 0 && <p className="mt-2 text-xs text-mid">Sources: {board.sources.map((s) => `${s.name}${s.licence ? ` (${s.licence})` : ''}`).join('; ')}.</p>}
    </Page>
  )
}

/** A hub: a heading, an intro and groups of links. */
export function HubView({ h1, intro, trail, groups, path }: { h1: string; intro: string; trail: Array<[string, string?]>; groups: Array<{ title: string; links: Array<{ href: string; label: string }> }>; path: string }) {
  return <GridView page={{ path, canonical: path, title: h1, description: intro, h1, lead: intro, trail, sections: [], faqs: [], links: groups, cta: { label: 'Get an estimate', href: '/request' }, facts: 0, credit: null }} />
}
