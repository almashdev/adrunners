import '@almash/kit/seo-viz/viz.css'
import '@almash/kit/seo-viz/viz-standalone.css'
import './viz.css'
import type { VizSection, VizStat } from '@almash/kit/seo-viz'
import type { GridPage } from '@/lib/seo-grid/engine'

// REQ-081: a grid page as sections of the kit's visual board. Every figure comes from the same strings the page's text
// uses (the place facts and the item tables); nothing is added.
const ICONS: Array<[RegExp, string]> = [
  [/^About /, 'pin'], [/coming soon|in /i, 'globe'], [/planning this for/i, 'users'], [/flyer|door|print|size|paper|stock/i, 'receipt'],
  [/deliver|distribut|route|walk|drop/i, 'route'], [/time|when|season|schedule|week/i, 'calendar'], [/price|cost|budget|\$/i, 'dollar'],
]
const iconFor = (h: string) => ICONS.find(([r]) => r.test(h))?.[1] ?? 'sparkle'

/** "Population: 4,123 people (GeoNames)." and "X is about 12 km away." rows of a place block become tiles and bars. */
function place(h: string, ul: string[]): Pick<VizSection, 'stats' | 'chart'> {
  const stats: VizStat[] = []
  const bars: Array<{ label: string; value: number; text: string }> = []
  for (const t of ul) {
    const pop = /^Population: ([\d,]+) people/.exec(t)
    const pos = /^Position: (-?[\d.]+, -?[\d.]+)\.$/.exec(t)
    const near = /^(.+) is about (under 1 km|(\d+) km) away\.$/.exec(t)
    if (pop) stats.push({ value: pop[1]!, unit: 'people', label: `Population of ${h.replace(/^About /, '')}`, icon: 'users', key: true })
    else if (pos) stats.push({ value: pos[1]!, label: 'Position (latitude, longitude)', icon: 'globe' })
    else if (near) bars.push({ label: near[1]!, value: near[3] ? Number(near[3]) : 0.5, text: near[2]! })
  }
  return { stats: stats.length ? stats : undefined, chart: bars.length >= 2 ? { caption: 'Distance to nearby places', bars } : undefined }
}

export function vizSections(page: GridPage): VizSection[] {
  const out: VizSection[] = page.sections.map((s, n) => ({
    id: `s${n}`, heading: s.h, icon: iconFor(s.h), paras: [...(s.p ?? []), ...(s.ul ?? [])],
    ...(s.h.startsWith('About ') && s.ul ? place(s.h, s.ul) : {}),
  }))
  if (page.table) out.push({ id: 'table', heading: page.table.caption, icon: 'chart', paras: [], table: { head: page.table.head, rows: page.table.rows } })
  page.links.forEach((g, n) => { if (g.links.length) out.push({ id: `l${n}`, heading: g.title, icon: 'route', paras: [], links: g.links }) })
  return out
}
