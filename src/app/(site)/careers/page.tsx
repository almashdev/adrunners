import Link from 'next/link'
import { card, btn, cardWhite, Page } from '@/features/site/Page'
import { meta } from '@/lib/page-meta'
import { CAREERS as C, DELIVER } from '@/features/site/pages-copy'
import { CAREERS_HOME, openRoles } from '@/server/careers'

const PATH = '/careers'
export const metadata = meta({ title: 'Careers and Open Roles', path: PATH,
  description: 'Open roles at AdRunners. See what we are hiring for and apply through the central Almash application with your role already selected.' })

export default async function CareersPage() {
  const roles = await openRoles()
  return (
    <Page tag={C.tag} title={C.title} trail={[['Home', '/'], ['Careers']]} path={PATH}
      lead={C.lead}>
      {!roles || roles.length === 0 ? (
        <div className={`${card} sm:p-10`}>
          <p className="font-display text-lg font-bold text-black">{roles ? C.none : C.failed}</p>
          <p className="mt-2 text-mid">{C.noneBody}</p>
          <a href={CAREERS_HOME} className={`${btn} mt-4`}>{C.allCta}</a>
        </div>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {roles.map((r) => (
            <li key={r.id} className={cardWhite}>
              <h2 className="font-display text-xl font-extrabold text-black">{r.title}</h2>
              <p className="mt-1 text-sm text-mid">{[r.type, r.location].filter(Boolean).join(' · ')}</p>
              {r.summary && <p className="mt-3 text-mid">{r.summary}</p>}
              <a href={r.applyUrl} className={`${btn} mt-4`}>Apply for {r.title}</a>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-8"><Link href="/deliver" className="inline-flex min-h-11 items-center font-semibold text-brand-dark underline underline-offset-4">{DELIVER.careersLink}</Link></p>
    </Page>
  )
}
