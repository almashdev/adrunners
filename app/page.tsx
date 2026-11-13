import { Navbar } from '@/components/Navbar'
import { Hero } from '@/components/Hero'
import { ValueStrip } from '@/components/ValueStrip'
import { HowItWorks } from '@/components/HowItWorks'
import { WhyAdRunners } from '@/components/WhyAdRunners'
import { Areas } from '@/components/Areas'
import { Calculator } from '@/components/Calculator'
import { WebSupport } from '@/components/WebSupport'
import { ContactForm } from '@/components/ContactForm'
import { FinalCTA } from '@/components/FinalCTA'
import { Footer } from '@/components/Footer'

export default function Home() {
  return (
    <main>
      <Navbar />
      <Hero />
      <ValueStrip />
      <HowItWorks />
      <WhyAdRunners />
      <Areas />
      <Calculator />
      <WebSupport />
      <ContactForm />
      <FinalCTA />
      <Footer />
    </main>
  )
}
