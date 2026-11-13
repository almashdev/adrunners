import { Legal } from '@/features/site/Legal'
import { Page } from '@/features/site/Page'
import { meta } from '@/lib/page-meta'
import { setting } from '@/lib/site-types'
import { siteData } from '@/server/site'

const PATH = '/terms'
export const metadata = meta({ title: 'Terms of Service', path: PATH,
  description: 'The terms for using the AdRunners website: estimates and requests, how a slot on a run is confirmed, industry exclusivity, artwork and contact.' })

export default async function TermsPage() {
  const site = await siteData()
  const email = setting(site, 'support_email')
  return (
    <Page tag="Legal" title="Terms of service" trail={[['Home', '/'], ['Terms']]} path={PATH}>
      <Legal updated="November 13, 2026" sections={[
        { title: 'Estimates and requests', body: <p>{setting(site, 'estimate_note')} Sending a request does not book a slot and does not hold one. A slot is booked when we confirm it with you.</p> },
        { title: 'Runs and exclusivity', body: <p>Each shared run in an area takes one business per industry and a set number of advertisers. A run that is full, or that already has a business in your industry, cannot take your campaign. We will offer you another date.</p> },
        { title: 'Artwork', body: <p>You are responsible for what your artwork says and for having the right to use everything in it. We may decline artwork that is unlawful, misleading or offensive.</p> },
        { title: 'Using this site', body: <p>Do not misuse the site, send forms by automated means, or try to reach parts of it that are not public.</p> },
        { title: 'Contact', body: <p>Questions about these terms: <a className="underline" href={`mailto:${email}`}>{email}</a>.</p> },
      ]} />
    </Page>
  )
}
