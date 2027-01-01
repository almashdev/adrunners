import type { Metadata } from 'next'
import { Phone } from 'lucide-react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { cache } from 'react'
import { onColour } from '@/features/design/colour'
import { LandingCounter, LandingForm } from '@/features/landing/LandingForm'
import { LandingView } from '@/features/landing/LandingView'
import { phoneShown, telHref } from '@/features/results/model'
import { publicPage } from '@/server/results'

// An advertiser's campaign page (0090): one offer, fast, no menus. It belongs to the advertiser, so it carries their name
// and colour, is kept out of search, and closes politely after its end date.
export const dynamic = 'force-dynamic'
const read = cache((slug: string) => publicPage(slug))
type P = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const p = await read((await params).slug).catch(() => null)
  const robots = { index: false, follow: false }
  if (!p) return { title: 'Page not found', robots }
  return p.ended ? { title: p.business, robots } : { title: `${p.headline} | ${p.business}`, description: p.offer, robots }
}

export default async function CampaignPage({ params }: P) {
  const { slug } = await params, p = await read(slug)
  if (!p) notFound()
  const foot = <footer className="mx-auto mt-12 max-w-2xl px-5 pb-28 text-center text-sm text-black/65 sm:px-8 sm:pb-12">{p.business}. Page by <Link href="/" prefetch={false} className="underline underline-offset-2">AdRunners</Link></footer>
  if (p.ended) {
    return (
      <main className="flex min-h-dvh flex-col bg-white text-black" data-testid="landing-ended">
        <div className="mx-auto my-auto max-w-md px-6 py-16 text-center">
          <p className="text-sm font-semibold text-black/65">{p.business}</p>
          <h1 className="mt-3 text-balance font-display text-3xl font-extrabold tracking-tight">This offer has ended</h1>
          <p className="mt-3 text-lg text-black/70">Thank you for looking. {p.phone ? 'Call to ask what is on now.' : 'Get in touch with them to ask what is on now.'}</p>
          {p.phone && <a href={telHref(p.phone)} className="mt-7 inline-flex min-h-[52px] items-center gap-2 rounded-2xl px-6 font-semibold" style={{ backgroundColor: p.colour, color: onColour(p.colour) }}><Phone aria-hidden="true" className="size-5" />Call {phoneShown(p.phone)}</a>}
        </div>
        {foot}
      </main>
    )
  }
  const pic = (f: string | null) => (f ? `/c/${p.slug}/${f}` : null)
  return (
    <main className="min-h-dvh bg-white">
      <LandingView page={p} pictures={{ logo: pic(p.logo), photo: pic(p.photo) }} form={<LandingForm slug={p.slug} business={p.business} colour={p.colour} consent={p.consent || `${p.business} may use what I wrote to answer me.`} />} />
      <LandingCounter slug={p.slug} />
      {foot}
      <div className="fixed inset-x-0 bottom-0 flex gap-3 border-t border-black/10 bg-white p-3 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:hidden">
        {p.phone && <a href={telHref(p.phone)} data-tap="call" className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl font-semibold ring-1 ring-inset ring-black/10" style={{ backgroundColor: p.colour, color: onColour(p.colour) }}><Phone aria-hidden="true" className="size-5" />Call</a>}
        <a href="#write" className="inline-flex min-h-12 flex-1 items-center justify-center rounded-xl font-semibold ring-1 ring-inset ring-black/15">Send a message</a>
      </div>
    </main>
  )
}
