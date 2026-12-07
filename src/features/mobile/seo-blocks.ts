import type { VizSection, VizStat } from '@almash/kit/seo-viz';
import type { Block } from './blocks.ts';

// REQ-094: the SEO visual board (@almash/kit/seo-viz) as native blocks. Same rules as the website board: the key tiles of all
// sections form one "At a glance" band (3 or more), a tile the band shows is not drawn again, a short two-column table is a
// list of facts, a long table is a table. Every figure and sentence comes from the VizSection, nothing is added. Pure code.

const pairs = (t: VizSection['table']) => !!t && t.head.length === 2 && t.rows.length <= 10 && t.rows.every((r) => (r[1] ?? '').length <= 70);
const tile = (x: VizStat) => ({ label: x.label, value: x.value, ...(x.unit ? { unit: x.unit } : {}) });

export function boardBlocks(sections: readonly VizSection[], glanceTitle = 'At a glance'): Block[] {
  const out: Block[] = [];
  const seen = new Set<string>();
  const glance: VizStat[] = [];
  for (const s of sections) for (const x of s.stats ?? []) {
    const k = `${x.label}|${x.value}`;
    if (x.key && !seen.has(k) && glance.length < 8) { seen.add(k); glance.push(x); }
  }
  const showGlance = glance.length >= 3;
  if (showGlance) out.push({ kind: 'heading', level: 2, text: glanceTitle }, { kind: 'stats', items: glance.map(tile) });
  for (const s of sections) {
    const stats = (s.stats ?? []).filter((x) => !(showGlance && x.key && seen.has(`${x.label}|${x.value}`)));
    const isPairs = pairs(s.table);
    const covered = new Set((s.stats ?? []).map((x) => x.label.toLowerCase()));
    const specRows = isPairs ? s.table!.rows.filter((r) => !covered.has((r[0] ?? '').toLowerCase())) : [];
    out.push({ kind: 'heading', level: 2, text: s.heading });
    if (stats.length) out.push({ kind: 'stats', items: stats.map(tile) });
    if (specRows.length) out.push({ kind: 'table', head: s.table!.head, rows: specRows });
    if (s.chart) out.push({ kind: 'bars', title: s.chart.caption, ...(s.chart.max ? { max: s.chart.max } : {}), items: s.chart.bars.map((b) => ({ label: b.label, value: b.value, text: b.text })) });
    if (s.timeline?.length) out.push({ kind: 'timeline', items: s.timeline.map((t) => ({ when: t.when, title: t.title, ...(t.sub ? { sub: t.sub } : {}), ...(t.href ? { href: t.href } : {}) })) });
    if (s.table && !isPairs) out.push({ kind: 'table', head: s.table.head, rows: s.table.rows });
    for (const p of s.paras) out.push({ kind: 'text', text: p, quiet: true });
    if (s.links?.length) out.push({ kind: 'links', items: s.links.map((l) => ({ label: l.label, href: l.href })) });
  }
  return out;
}

export function faqBlocks(items: ReadonlyArray<{ question: string; answer: string }>, title = 'Questions'): Block[] {
  return items.length ? [{ kind: 'heading', level: 2, text: title }, { kind: 'faq', items: items.map((f) => ({ q: f.question, a: f.answer })) }] : [];
}
