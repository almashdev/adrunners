import { ContactForm } from '@/features/site/ContactForm'
import { Footer } from '@/features/site/Footer'
import { PageJsonLd } from '@/features/site/JsonLd'
import { Navbar } from '@/features/site/Navbar'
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
      <section className="bg-cream pt-28 pb-10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <span className="section-tag">{C.tag}</span>
          <h1 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-black sm:text-5xl">{C.title}</h1>
          <div className="mt-4 h-[3px] w-12 rounded-full bg-brand" />
        </div>
      </section>
      <ContactForm extended />
      <Footer />
    </main>
  )
}
