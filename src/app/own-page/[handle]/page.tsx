import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { cache } from 'react'
import '@almash/kit/personal-page/personal-page.css'
import '@almash/kit/plans/plans.css'
import '@/features/staff-pages/staff-pages.css'
import { pageCards, pageMetaOf } from '@/features/staff-pages/model'
import { PublicPage } from '@/features/staff-pages/PublicPage'
import { ORIGIN } from '@/lib/seo'
import { siteData } from '@/server/site'
import { formStamp, photoPath, staffPage } from '@/server/staff-pages'

// A sales person's page on their own domain (Pro). Only src/proxy.ts leads here, for a proven domain of a live page; the address
// itself answers 404. No menu, no chat, no cookie: the page is the person's. Its links lead to this site and name the page.
export const dynamic = 'force-dynamic'
const read = cache((handle: string) => staffPage(handle))
type P = { params: Promise<{ handle: string }> }

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const p = await read((await params).handle)
  if (!p?.domain) return { title: 'Page not found', robots: { index: false, follow: false } }
  const m = pageMetaOf(p), url = `https://${p.domain}/`, photo = photoPath(p)
  return { title: m.title, description: m.description, alternates: { canonical: url }, manifest: null, openGraph: { title: m.title, description: m.description, url, type: 'website', images: photo ? [`https://${p.domain}${photo}`] : undefined } }
}

export default async function OwnPage({ params }: P) {
  const p = await read((await params).handle)
  if (!p?.domain) notFound()
  const site = await siteData()
  return <div className="min-h-dvh bg-white"><PublicPage page={p} items={pageCards(site, p.items, ORIGIN, p.handle)} photo={photoPath(p)} home={`${ORIGIN}/?via=${p.handle}`} stamp={formStamp(p.handle)} /></div>
}
