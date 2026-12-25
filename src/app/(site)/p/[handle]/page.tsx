import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { cache } from 'react'
import '@almash/kit/personal-page/personal-page.css'
import '@almash/kit/plans/plans.css'
import '@/features/staff-pages/staff-pages.css'
import { Footer } from '@/features/site/Footer'
import { PageJsonLd } from '@/features/site/JsonLd'
import { Navbar } from '@/features/site/Navbar'
import { pageCards, pageMetaOf } from '@/features/staff-pages/model'
import { PublicPage } from '@/features/staff-pages/PublicPage'
import { meta } from '@/lib/page-meta'
import { siteData } from '@/server/site'
import { photoPath, staffPage } from '@/server/staff-pages'

// A sales person's public page (REQ-115, 0086) on this site's address. A draft, a page taken down and a suspended person are a 404.
const read = cache((handle: string) => staffPage(handle))
type P = { params: Promise<{ handle: string }> }

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const p = await read((await params).handle)
  if (!p) return { title: 'Page not found', robots: { index: false, follow: false } }
  const m = meta({ ...pageMetaOf(p), path: `/p/${p.handle}`, modified: p.updated_at })
  // one page, one address in search: the own domain when there is one
  return p.domain ? { ...m, alternates: { canonical: `https://${p.domain}/` } } : m
}

export default async function StaffPage({ params }: P) {
  const p = await read((await params).handle)
  if (!p) notFound()
  const site = await siteData()
  return (
    <div className="bg-white">
      <Navbar />
      <PageJsonLd trail={[['Home', '/'], ['Contact', '/contact'], [p.name]]} path={`/p/${p.handle}`} />
      <div className="page-top pt-16"><PublicPage page={p} items={pageCards(site, p.items)} photo={photoPath(p)} home="/" /></div>
      <Footer />
    </div>
  )
}
