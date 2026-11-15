import { Legal } from '@/features/site/Legal'
import { Page } from '@/features/site/Page'
import { meta } from '@/lib/page-meta'
import { setting } from '@/lib/site-types'
import { siteData } from '@/server/site'

const PATH = '/privacy'
export const metadata = meta({ title: 'Privacy Policy', path: PATH,
  description: 'What AdRunners collects when you use this site or send a request, why we collect it, how long we keep it, and how to see, fix or delete it.' })

export default async function PrivacyPage() {
  const email = setting(await siteData(), 'support_email')
  return (
    <Page tag="Legal" title="Privacy policy" trail={[['Home', '/'], ['Privacy']]} path={PATH}>
      <Legal updated="November 15, 2026" sections={[
        { title: 'What we collect', body: <><p>When you send a form we keep what you typed: your name, business name, email address, phone number, your message and the campaign you set up (area, run date, quantity, estimate).</p><p>When you browse the site we record page views and a few actions, such as opening the calculator. We do not set a tracking cookie and we do not store your IP address. A visit is tied to a short code that changes every day.</p></> },
        { title: 'Payments, saved cards and signatures', body: <p>Card payments go straight to our payment provider; we never see your card number. If you choose to keep your card, the provider keeps it and we keep only its brand, last four digits and expiry, so you can pay your next quote in one tap. Remove it from your account at any time. When you sign the advertising terms we keep the name you typed, the time, the text you signed and the network details of the device you signed from, as evidence of the signature.</p> },
        { title: 'Discount game', body: <p>If you play the discount game we keep your email address, the name and mobile number you choose to add, and the code you won, so we can send the code, remind you before it ends when you ask us to, and call to help plan your first run.</p> },
        { title: 'Why we collect it', body: <p>To reply to you, to price and run your campaign, to keep the site safe from abuse, and to see which pages help people. We do not sell your information.</p> },
        { title: 'Email from us', body: <p>We send you the emails your request needs, such as a confirmation. We send tips and offers only if you ticked the box or asked us about a campaign in the last six months, and every one of those emails has a one-click unsubscribe. Unsubscribing covers AdRunners only and does not stop the emails a booked campaign needs.</p> },
        { title: 'Who helps us', body: <p>We use service providers to send email, to check that forms are sent by people (Cloudflare Turnstile), and to host the site. They handle your information only to do that work for us.</p> },
        { title: 'How long we keep it', body: <p>Visit records are deleted after 90 days. Requests and campaign records are kept while you are a customer and for as long as tax and business records must be kept.</p> },
        { title: 'Your choices', body: <p>You can delete your account yourself from the bottom of your account page: we erase your name, email address, phone number and saved card, and keep past payment records without your name for as long as tax law asks. You can also ask to see, correct or delete your information. Write to <a className="underline" href={`mailto:${email}`}>{email}</a> and we will answer within 30 days.</p> },
      ]} />
    </Page>
  )
}
