import '@almash/kit/personal-page/personal-page.css'
import '@almash/kit/plans/plans.css'
import '@/features/staff-pages/staff-pages.css'
import { NotForRole } from '@/features/staff/NotForRole'
import { Live } from '@/features/staff/Live'
import { Panel, Title } from '@/features/staff/ui'
import { cnameTarget, pageChoices } from '@/features/staff-pages/model'
import { MyPageEditor, MyPlan } from '@/features/staff-pages/MyPage'
import { paymentsReady } from '@/integrations/payments'
import { SITE_DOMAIN } from '@/lib/domain'
import { setting } from '@/lib/site-types'
import { siteDataFresh } from '@/server/site'
import { requireStaff } from '@/server/staff'
import { myPage, photoFile } from '@/server/staff-pages'

export const dynamic = 'force-dynamic'

// A sales person's own public page and its plan (REQ-115, 0086).
export default async function MyPageScreen() {
  const staff = await requireStaff('/staff/my-page')
  if (staff.role !== 'sales') return <NotForRole title="My page" who="Sales" />
  const [me, site] = await Promise.all([myPage(staff), siteDataFresh()])
  const g = me.mine.page
  return (
    <>
      <Live topics={['pages', 'plans']} />
      <Title sub="Your own page on the web: who you are, the areas and runs you sell, and a form that sends people straight to your leads.">My page</Title>
      <div className="grid gap-5 [&>*]:min-w-0">
        <Panel><MyPageEditor me={me} origin={setting(site, 'site_origin')} choices={pageChoices(site)} cname={cnameTarget(SITE_DOMAIN)} photo={g?.photo_key ? `/staff/my-page/photo?v=${photoFile(g.photo_key)}` : null} /></Panel>
        <div id="plan" className="scroll-mt-24"><Panel title="Your plan"><MyPlan plan={me.plan} cards={paymentsReady()} /></Panel></div>
      </div>
    </>
  )
}
