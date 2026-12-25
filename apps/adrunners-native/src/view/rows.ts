// A view document as the rows the app draws (rows.test.ts). Cards that follow one another share a grid on a tablet; the
// website's breadcrumb goes, because the app has a back button.
import type { Block } from '@almash/kit/native-app/view';

export type CardBlock = Extract<Block, { t: 'card' }>;
export type RowItem = { key: string; ids: string[]; block?: Block; cards?: CardBlock[] };
const isTrail = (b: Block | undefined): boolean => b?.t === 'rich' && b.parts[0]?.to === '/' && b.parts[0].text === 'Home';

export function rowsOf(blocks: unknown): RowItem[] {
  const all = (Array.isArray(blocks) ? blocks : []).filter((b): b is Block => !!b && typeof b === 'object' && typeof (b as Block).t === 'string');
  const out: RowItem[] = [];
  (isTrail(all[0]) ? all.slice(1) : all).forEach((b, i) => {
    const last = out.at(-1);
    if (b.t === 'card' && last?.cards) { last.cards.push(b); if (b.id) last.ids.push(b.id); } else out.push({ key: `${i}-${b.t}`, ids: b.id ? [b.id] : [], ...(b.t === 'card' ? { cards: [b] } : { block: b }) });
  });
  return out;
}
export const rowIndex = (rows: RowItem[], id: string): number => rows.findIndex((r) => r.ids.includes(id));
/** Rows of `n` cards. */
export const chunk = <T,>(list: T[], n: number): T[][] => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));
/** How wide each column of a table wants to be, from its longest text: narrow for a figure, at most two lines or so for words. */
export const tableWidths = (head: string[], rows: string[][]): number[] => head.map((h, x) => Math.min(210, Math.max(64, 26 + 7.4 * Math.max((h ?? '').length, ...rows.map((r) => (r[x] ?? '').length)))));
