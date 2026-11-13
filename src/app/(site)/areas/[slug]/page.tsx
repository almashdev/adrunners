import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Navbar } from '@/features/site/Navbar'
import { AreaHero } from '@/features/site/AreaHero'
import { HowItWorks } from '@/features/site/HowItWorks'
import { WhyAdRunners } from '@/features/site/WhyAdRunners'
import { FinalCTA } from '@/features/site/FinalCTA'
import { Footer } from '@/features/site/Footer'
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
