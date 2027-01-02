import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { service } from '@almash/kit/seo'
import { AreaHero } from '@/features/site/AreaHero'
import { FinalCTA } from '@/features/site/FinalCTA'
import { Footer } from '@/features/site/Footer'
import { HowItWorks } from '@/features/site/HowItWorks'
import { PageJsonLd } from '@/features/site/JsonLd'
import { Navbar } from '@/features/site/Navbar'
import { OpenRuns } from '@/features/request/OpenRuns'
import { NearAreas } from '@/features/waitlist/NearAreas'
import { RunNewsLink } from '@/features/run-news/RunNewsLink'
import { AreaMap } from '@/features/site/AreaMap'
import { WhyAdRunners } from '@/features/site/WhyAdRunners'
import { meta } from '@/lib/page-meta'
import { seo } from '@/lib/seo'
import { rateCard } from '@/lib/pricing'
import { areaLinks } from '@/lib/seo-grid/area-links'
import { Section, SectionHead } from '@/features/site/Parts'
import { siteData } from '@/server/site'

// Area pages come from the areas table, so a new area needs no code. An unknown or switched-off area is a 404.
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const area = (await siteData()).areas.find((a) => a.slug === slug)
  if (!area) return { title: 'Area Not Found | AdRunners', robots: { index: false, follow: true } }
  return meta({ title: area.meta_title, rawTitle: true, description: area.meta_description, path: `/areas/${area.slug}`, modified: area.updated_at })
}

export default async function AreaPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const site = await siteData()
  const area = site.areas.find((a) => a.slug === slug)
  if (!area) notFound()
  const path = `/areas/${area.slug}`
  return (
    <main>
      <Navbar />
      <PageJsonLd trail={[['Home', '/'], ['Areas', '/areas'], [area.name]]} path={path}
        nodes={[service(seo, { name: `Door hanger and flyer printing and delivery in ${area.name}`, path, description: area.meta_description, serviceType: 'Door hanger and flyer distribution', areaServed: [area.name] })]} />
      <AreaHero area={area} card={rateCard(site)} />
      <Section id="runs">
          <SectionHead title={`Open runs in ${area.name}`} lead="One business per industry on each run. Pick a date to ask for your slot." />
          <OpenRuns area={area} trades={site.industries} />
          <NearAreas site={site} area={area} />
          <RunNewsLink site={site} area={area.slug} />
          {area.map && <AreaMap slug={area.slug} name={area.name} map={area.map} />}
          <p className="mt-6 text-sm text-mid">
            Other areas: {site.areas.filter((a) => a.slug !== area.slug).map((a, i) => (
              <span key={a.slug}>{i > 0 && ', '}<Link href={`/areas/${a.slug}`} className="underline underline-offset-2">{a.name}</Link></span>
            ))}. See <Link href="/pricing" className="underline underline-offset-2">door hanger and flyer pricing</Link>.
          </p>
          <ul className="mt-2 flex flex-wrap gap-x-5 text-sm text-mid">{areaLinks(area.name).map((l) => <li key={l.href}><Link href={l.href} prefetch={false} className="inline-flex min-h-[40px] items-center underline underline-offset-2">{l.label}</Link></li>)}</ul>
      </Section>
      <HowItWorks tag={false} />
      <WhyAdRunners />
      <FinalCTA />
      <Footer />
    </main>
  )
}
