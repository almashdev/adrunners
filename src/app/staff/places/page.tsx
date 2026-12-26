import Link from 'next/link'
import { Act } from '@/features/staff/Act'
import { sinput } from '@/features/staff/styles'
import { Live } from '@/features/staff/Live'
import { Panel, Table, td, Title } from '@/features/staff/ui'
import { door, requireStaff } from '@/server/staff'

interface Places { scope: string; counts: { all: number; in_scope: number; served: number; with_facts: number }; areas: Array<{ id: string; name: string }>
  places: Array<{ slug: string; name: string; kind: string; region: string; area_id: string | null; area: string | null; population: number | null; lat: number | null; lng: number | null; facts_source: string | null }> }

const NO_RUN = 'No run here yet'
/** The area of one place, to change. `value` is what the row says, so the list above finds and filters by it, not by every option. */
const AreaForm = ({ slug, name, area, areas }: { value: string; slug: string; name: string; area: string | null; areas: Places['areas'] }) => (
  <Act action="place_set" hidden={{ slug }} label="Save" quiet className="flex gap-2">
    <label className="sr-only" htmlFor={`a-${slug}`}>Delivery area for {name}</label>
    <select id={`a-${slug}`} name="area_id" defaultValue={area ?? ''} className={sinput}><option value="">{NO_RUN}</option>{areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
  </Act>)

// The places behind the search pages: Ontario's municipalities from the province's own list (kit places). A place page
// may be indexed only when a delivery area serves it and its population and coordinates carry a named source.
// Every role reads this; an Admin links areas and records figures. No figure is filled in by the system.
export default async function PlacesPage() {
  const staff = await requireStaff('/staff/places')
  const d = await door<Places>(staff, 'staff_read', 'places')
  const admin = staff.role === 'admin'
  return (
    <>
      <Live topics={['seo']} />
      <p className="mb-2 text-sm"><Link href="/staff/seo" className="text-brand-dark underline underline-offset-2">SEO</Link></p>
      <Title sub={`${d.counts.all} Ontario municipalities. ${d.counts.in_scope} in the ${d.scope === 'full' ? 'Full' : 'Core (Toronto area)'} scope, ${d.counts.served} with an area, ${d.counts.with_facts} with figures.`}>Places</Title>
      <Panel>
        <p className="mb-4 text-sm text-mid">A place with a delivery area shows its runs and prices. Search engines list a page only when its population and coordinates name their source and it passes the quality gate in Settings.</p>
        <Table head={['Place', 'Region', 'Area', 'Figures']} label="Places" list={{ filters: ['Region', 'Area'] }}>
          {d.places.map((p) => (
            <tr key={p.slug}>
              <td className={td}><Link href={`/distribution/door-hangers/${p.slug}`} className="font-medium underline underline-offset-2">{p.name}</Link><span className="block text-xs text-mid">{p.kind}</span></td>
              <td className={td}>{p.region}</td>
              <td className={td}>{admin ? <AreaForm value={p.area ?? NO_RUN} slug={p.slug} name={p.name} area={p.area_id} areas={d.areas} /> : p.area ?? NO_RUN}</td>
              <td className={td}>{admin ? (<details><summary className="min-h-[40px] cursor-pointer py-2 text-sm">{p.population ? `${p.population.toLocaleString('en-CA')} people` : 'No figures yet'}, <span className="font-semibold text-brand-dark underline underline-offset-2">{p.population ? 'change' : 'add'}</span></summary>
                <Act action="place_set" hidden={{ slug: p.slug }} label="Save" quiet className="grid gap-2 sm:grid-cols-3">
                  <input aria-label={`Population of ${p.name}`} name="population" inputMode="numeric" defaultValue={p.population ?? ''} placeholder="Population" className={sinput} />
                  <input aria-label={`Latitude of ${p.name}`} name="lat" inputMode="decimal" defaultValue={p.lat ?? ''} placeholder="Latitude" className={sinput} />
                  <input aria-label={`Longitude of ${p.name}`} name="lng" inputMode="decimal" defaultValue={p.lng ?? ''} placeholder="Longitude" className={sinput} />
                  <input aria-label={`Source of the figures for ${p.name}`} name="facts_source" defaultValue={p.facts_source ?? ''} maxLength={200} placeholder="Source, for example Statistics Canada, 2021 Census" className={`${sinput} sm:col-span-3`} />
                </Act></details>) : p.facts_source ? `${p.population?.toLocaleString('en-CA') ?? ''} people (${p.facts_source})` : 'None yet'}</td>
            </tr>))}
        </Table>
      </Panel>
    </>
  )
}
