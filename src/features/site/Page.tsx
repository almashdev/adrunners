import Link from 'next/link'
import type { Node, Trail } from '@almash/kit/seo'
import type { ReactNode } from 'react'
import { Footer } from './Footer'
import { PageJsonLd } from './JsonLd'
import { Navbar } from './Navbar'

// The frame of every inner page: navigation, breadcrumb, one h1 with the brand rule under it, the content, the footer.
export function Page({ tag, title, lead, trail, path, nodes, children }: { tag: string; title: string; lead?: string; trail: Trail; path: string; nodes?: Array<Node | null>; children: ReactNode }) {
  return (
    <main>
      <Navbar />
      <PageJsonLd trail={trail} path={path} nodes={nodes} />
      <section className="bg-cream pt-28 pb-12">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <nav aria-label="Breadcrumb" className="mb-5 text-sm text-mid">
            <ol className="flex flex-wrap gap-x-2">
              {trail.map(([name, href], i) => (
                <li key={name} className="flex gap-x-2">
                  {i > 0 && <span aria-hidden="true">/</span>}
                  {href ? <Link href={href} className="underline-offset-2 hover:underline">{name}</Link> : <span aria-current="page">{name}</span>}
                </li>
              ))}
            </ol>
          </nav>
          <span className="section-tag">{tag}</span>
          <h1 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-black sm:text-5xl">{title}</h1>
          <div className="mt-4 h-[3px] w-12 rounded-full bg-brand" />
          {lead && <p className="mt-5 max-w-2xl text-lg leading-relaxed text-mid">{lead}</p>}
        </div>
      </section>
      <section className="bg-white py-12 lg:py-16">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">{children}</div>
      </section>
      <Footer />
    </main>
  )
}

export const btn = 'btn btn--primary btn-shimmer inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-brand-dark px-6 py-3 font-semibold text-white transition-colors hover:bg-brand-deep'
export const h2 = 'font-display text-2xl font-extrabold tracking-tight text-black'
export const card = 'rounded-2xl border border-border bg-cream p-6'
