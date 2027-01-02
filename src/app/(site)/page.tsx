import { Navbar } from '@/features/site/Navbar'
import { Hero } from '@/features/site/Hero'
import { ValueStrip } from '@/features/site/ValueStrip'
import { HowItWorks } from '@/features/site/HowItWorks'
import { WhyAdRunners } from '@/features/site/WhyAdRunners'
import { Areas } from '@/features/site/Areas'
import { Calculator } from '@/features/site/Calculator'
import { CompareWays } from '@/features/site/CompareWays'
import { HomeFaq } from '@/features/site/HomeFaq'
import { HomeReviews } from '@/features/site/Reviews'
import { Sizes } from '@/features/site/Sizes'
import { WebSupport } from '@/features/site/WebSupport'
import { ContactForm } from '@/features/site/ContactForm'
import { FinalCTA } from '@/features/site/FinalCTA'
import { Footer } from '@/features/site/Footer'
import { meta } from '@/lib/page-meta'
import { SITE_DESCRIPTION, SITE_TITLE } from '@/lib/seo'

export const metadata = meta({ title: SITE_TITLE, rawTitle: true, description: SITE_DESCRIPTION, path: '/' })

export default function Home() {
  return (
    <main>
      <Navbar />
      <Hero />
      <ValueStrip />
      <Areas />
      <HowItWorks />
      <WhyAdRunners />
      <Sizes />
      <Calculator />
      <CompareWays />
      <WebSupport />
      <HomeReviews />
      <HomeFaq />
      <ContactForm />
      <FinalCTA />
      <Footer />
    </main>
  )
}
