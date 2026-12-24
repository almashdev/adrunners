import Link from 'next/link'
import type { Node, Trail } from '@almash/kit/seo'
import type { ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { Footer } from './Footer'
import { HangerArt, tradeOf } from './HangerArt'
import { PageJsonLd } from './JsonLd'
import { Navbar } from './Navbar'
import { wrap } from './Parts'

export { btn, card, cardWhite, h2 } from './Parts'

/** The top of an inner page: breadcrumb, one h1, a lead, and room beside it for buttons, a summary or a picture. */
export function PageHeader({ tag, title, lead, trail, side, art = true, children }: { tag: string; title: string; lead?: ReactNode; trail: Trail; side?: ReactNode; art?: boolean; children?: ReactNode }) {
  return (
    <section className="page-top relative overflow-hidden border-b border-black/10 bg-cream pt-16">
      <div className={`${wrap} relative grid items-end gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]`}>
        <div className="min-w-0 py-7 sm:py-9 lg:py-11">
          <nav aria-label="Breadcrumb" className="mb-4 text-sm text-mid">
            <ol className="flex flex-wrap items-center gap-x-1.5">
              {trail.map(([name, href], i) => (
                <li key={`${name}-${i}`} className="flex items-center gap-x-1.5">
                  {i > 0 && <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />}
                  {href ? <Link href={href} className="inline-flex min-h-[32px] items-center underline-offset-2 hover:underline">{name}</Link> : <span aria-current="page" className="text-black">{name}</span>}
                </li>
              ))}
            </ol>
          </nav>
          <p className="section-tag">{tag}</p>
          <h1 className="mt-2 max-w-3xl text-balance font-display text-[2rem] font-extrabold leading-[1.1] tracking-tight text-black [overflow-wrap:anywhere] sm:text-5xl">{title}</h1>
          {lead && <p className="mt-4 max-w-2xl text-pretty text-base leading-relaxed text-mid sm:text-lg">{lead}</p>}
          {children && <div className="mt-6 flex flex-wrap gap-3">{children}</div>}
        </div>
        {side ? <div className="min-w-0 pb-8 lg:py-10">{side}</div>
          : art ? <div className="fan fan--top hidden h-[210px] self-end lg:block" aria-hidden="true">{['landscaping', 'plumbing', 'dental'].map((id, i) => <div key={id} className="fan__card" style={{ ['--k' as string]: i - 1 }}><HangerArt trade={{ ...tradeOf(id), id: `top-${id}` }} className="block h-auto w-full drop-shadow-xl" /></div>)}</div> : null}
      </div>
    </section>
  )
}

// The frame of every inner page: navigation, the page top, the content across the full page width, the footer.
export function Page({ tag, title, lead, trail, path, nodes, side, art, actions, children }: { tag: string; title: string; lead?: ReactNode; trail: Trail; path: string; nodes?: Array<Node | null>; side?: ReactNode; art?: boolean; actions?: ReactNode; children: ReactNode }) {
  return (
    <main>
      <Navbar />
      <PageJsonLd trail={trail} path={path} nodes={nodes} />
      <PageHeader tag={tag} title={title} lead={lead} trail={trail} side={side} art={art}>{actions}</PageHeader>
      <section className="bg-white py-10 lg:py-14"><div className={wrap}>{children}</div></section>
      <Footer />
    </main>
  )
}
