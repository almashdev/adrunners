import type { Metadata } from 'next'
import { Navbar } from '@/features/site/Navbar'
import { ContactForm } from '@/features/site/ContactForm'
import { Footer } from '@/features/site/Footer'

export const metadata: Metadata = {
  title: 'Contact Us | AdRunners',
  description: 'Get in touch with AdRunners for door hanger printing and distribution services in the Greater Toronto Area.',
  alternates: {
    canonical: 'https://adrunners.ca/contact',
  },
}

export default function ContactPage() {
  return (
    <main>
      <Navbar />
      <div className="pt-16" />
      <ContactForm extended />
      <Footer />
    </main>
  )
}
