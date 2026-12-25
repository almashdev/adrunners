import Link from 'next/link'
import { livePages } from '@/server/staff-pages'
import { Section, SectionHead } from '@/features/site/Parts'

/** The sales people who have a page, on the Contact page: the one place of the site that leads to them. Nothing when there are none. */
export async function SalesPeople() {
  const people = await livePages().catch(() => [])
  if (!people.length) return null
  return (
    <Section>
      <SectionHead tag="Our people" title="Write to one of us" />
      <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3" data-testid="sales-people">
        {people.slice(0, 60).map((p) => (
          <li key={p.handle}><Link href={`/p/${p.handle}`} prefetch={false} className="flex min-h-[56px] items-center gap-3 rounded-xl border border-border bg-white p-4 transition-colors hover:border-brand">
            <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-light font-display font-bold text-brand-deep">{p.name.slice(0, 1).toUpperCase()}</span>
            <span className="min-w-0"><span className="block font-semibold text-black">{p.name}</span>{p.headline && <span className="block text-sm text-mid [overflow-wrap:anywhere]">{p.headline}</span>}</span>
          </Link></li>))}
      </ul>
    </Section>
  )
}
