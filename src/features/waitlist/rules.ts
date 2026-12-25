import type { SiteArea, SiteData, SiteRun } from '@/lib/site-types'

// Who still has room: one set of rules for the request form, the area pages and the phone app.
export interface Hold { run_id: string; industry: string }
export const isTaken = (r: SiteRun, industry: string, hold?: Hold | null): boolean => !!industry && industry !== 'other' && r.taken.includes(industry) && !(hold?.run_id === r.id && hold.industry === industry)
export const isFull = (r: SiteRun, hold?: Hold | null): boolean => r.open_slots < 1 && hold?.run_id !== r.id
export const isFree = (r: SiteRun, industry: string, hold?: Hold | null): boolean => !isFull(r, hold) && !isTaken(r, industry, hold)

export interface Option { area: SiteArea; run: SiteRun }
/** What to offer instead: the next open run here, then the nearest areas with room (one run each). */
export function otherOptions(site: Pick<SiteData, 'areas'>, area: SiteArea, run: SiteRun, industry: string): { here: Option | null; near: Option[] } {
  const later = [...area.runs].sort((a, b) => a.run_date.localeCompare(b.run_date)).filter((r) => r.id !== run.id && isFree(r, industry));
  const here = later.find((r) => r.run_date >= run.run_date) ?? later[0]
  const near = (area.near ?? []).flatMap((slug) => { const a = site.areas.find((x) => x.slug === slug), r = a?.runs.find((x) => isFree(x, industry)); return a && r ? [{ area: a, run: r }] : [] }).slice(0, 3)
  return { here: here ? { area, run: here } : null, near }
}
