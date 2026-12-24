import { ContactForm } from '@/features/site/ContactForm'
import { SalesPeople } from '@/features/staff-pages/SalesPeople'
import { Footer } from '@/features/site/Footer'
import { PageJsonLd } from '@/features/site/JsonLd'
import { Navbar } from '@/features/site/Navbar'
import { PageHeader } from '@/features/site/Page'
import { CONTACT_PAGE as C } from '@/features/site/pages-copy'
import { meta } from '@/lib/page-meta'

export const metadata = meta({
  title: 'Contact Us',
  description: 'Get in touch with AdRunners for door hanger printing and distribution services in the Greater Toronto Area.',
  path: '/contact',
})

export default function ContactPage() {
  return (
    <main>
      <Navbar />
      <PageJsonLd trail={[['Home', '/'], ['Contact']]} path="/contact" />
      <PageHeader tag={C.tag} title={C.title} trail={[['Home', '/'], ['Contact']]} />
      <ContactForm extended />
      <SalesPeople />
      <Footer />
    </main>
  )
}
