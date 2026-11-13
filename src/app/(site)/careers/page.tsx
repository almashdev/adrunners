import { card, btn, Page } from '@/features/site/Page'
import { meta } from '@/lib/page-meta'
import { CAREERS_HOME, openRoles } from '@/server/careers'

const PATH = '/careers'
export const metadata = meta({ title: 'Careers and Open Roles', path: PATH,
  description: 'Open roles at AdRunners. See what we are hiring for and apply through the central Almash application with your role already selected.' })

export default async function CareersPage() {
  const roles = await openRoles()
  return (
    <Page tag="Careers" title="Work with AdRunners" trail={[['Home', '/'], ['Careers']]} path={PATH}
      lead="We print and deliver local advertising across the Greater Toronto Area. These are the roles open right now.">
      {!roles || roles.length === 0 ? (
        <div className={card}>
          <p className="font-display text-lg font-bold text-black">{roles ? 'No AdRunners roles are open right now.' : 'The list of open roles could not be loaded just now.'}</p>
          <p className="mt-2 text-mid">Roles across the Almash group are listed on the central careers page.</p>
          <a href={CAREERS_HOME} className={`${btn} mt-4`}>See all Almash careers</a>
        </div>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {roles.map((r) => (
            <li key={r.id} className={card}>
              <h2 className="font-display text-xl font-extrabold text-black">{r.title}</h2>
              <p className="mt-1 text-sm text-mid">{[r.type, r.location].filter(Boolean).join(' · ')}</p>
              {r.summary && <p className="mt-3 text-mid">{r.summary}</p>}
              <a href={r.applyUrl} className={`${btn} mt-4`}>Apply for {r.title}</a>
            </li>
          ))}
        </ul>
      )}
    </Page>
  )
}
