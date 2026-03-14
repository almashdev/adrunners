import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Navbar } from '@/components/Navbar'
import { AreaHero } from '@/components/AreaHero'
import { HowItWorks } from '@/components/HowItWorks'
import { WhyAdRunners } from '@/components/WhyAdRunners'
import { FinalCTA } from '@/components/FinalCTA'
import { Footer } from '@/components/Footer'
import { areas, getAreaBySlug } from '@/lib/areas'

export function generateStaticParams() {
  return areas.map((area) => ({
    slug: area.slug,
  }))
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const area = getAreaBySlug(slug)
  
  if (!area) {
    return {
      title: 'Area Not Found | AdRunners',
    }
  }

  return {
    title: area.metaTitle,
    description: area.metaDescription,
    alternates: {
      canonical: `https://adrunners.ca/areas/${area.slug}`,
    },
  }
}

export default async function AreaPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const area = getAreaBySlug(slug)

  if (!area) {
    notFound()
  }

  return (
    <main>
      <Navbar />
      <AreaHero area={area} />
      <HowItWorks />
      <WhyAdRunners />
      <FinalCTA />
      <Footer />
    </main>
  )
}
