import { Legal } from '@/features/site/Legal'
import { termsDoc } from '@/features/site/legal-copy'
import { Page } from '@/features/site/Page'
import { meta } from '@/lib/page-meta'
import { setting } from '@/lib/site-types'
import { siteData } from '@/server/site'

const PATH = '/terms'
export const metadata = meta({ title: 'Terms of Service', path: PATH,
  description: 'AdRunners terms: quotes, signing and paying, bundles and promo codes, exclusivity, artwork and proofs, changes, cancellations, refunds and the site.' })

export default async function TermsPage() {
  const site = await siteData()
  const email = setting(site, 'support_email')
  return (
    <Page tag="Legal" title="Terms of service" trail={[['Home', '/'], ['Terms']]} path={PATH}>
      <Legal {...termsDoc(email, setting(site, 'estimate_note'))} />
    </Page>
  )
}
