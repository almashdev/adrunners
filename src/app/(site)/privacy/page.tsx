import { Legal } from '@/features/site/Legal'
import { privacyDoc } from '@/features/site/legal-copy'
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
      <Legal {...privacyDoc(email)} />
    </Page>
  )
}
