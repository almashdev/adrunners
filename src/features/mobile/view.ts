// REQ-094: a site page as a kit view document (@almash/kit/native-app/view). The server builds the blocks from the same data the
// website page reads; the app draws them with the kit's ViewScreen. These helpers are the only AdRunners wording of the kit blocks.
import type { Block, ViewDoc } from '@almash/kit/native-app/view';
export type { Block, ViewDoc };
export interface Cta { label: string; href: string; kind?: 'primary' | 'quiet' }
export interface CardItem { title: string; body?: string; image?: string; href?: string; badge?: string; icon?: string; number?: string }
export type RichPart = string | { href: string; text: string };

/** A path the page API accepts: a site path with plain segments, at most 200 characters. */
export const PAGE_PATH = /^\/[A-Za-z0-9_\-./~%]{0,198}$/;
export function readPagePath(v: unknown): string | null {
  if (typeof v !== 'string' || !PAGE_PATH.test(v) || v.includes('..') || v.includes('//')) return null;
  return v === '/' ? v : v.replace(/\/+$/, '');
}

/** Where a link goes in the app. The app has no in-page anchors: "/#areas" opens "/", a link to a section of the same page is dropped. */
export const link = (href: string): string | undefined => (href.startsWith('#') ? undefined : href.startsWith('/') ? href.replace(/#.*/, '') || '/' : href);
const toOf = (href?: string) => { const t = href ? link(href) : undefined; return t ? { to: t } : {}; };

export const ctas = (list: Cta[]) => list.flatMap((c) => { const t = link(c.href); return t ? [{ label: c.label, to: t, ...(c.kind ? { kind: c.kind } : {}) }] : []; });
export const buttons = (list: Cta[]): Block[] => ctas(list).map((c) => ({ t: 'button', ...c }));
export const hero = (eyebrow: string | undefined, title: string, lead?: string, list: Cta[] = [], more: { image?: string; alt?: string } = {}): Block =>
  ({ t: 'hero', ...(eyebrow ? { eyebrow } : {}), title, ...(lead ? { lead } : {}), ...more, ...(list.length ? { ctas: ctas(list) } : {}) });
export const h2 = (text: string, eyebrow?: string): Block => ({ t: 'h2', text, ...(eyebrow ? { eyebrow } : {}) });
export const h3 = (text: string): Block => ({ t: 'h3', text });
export const p = (text: string, quiet = true): Block => ({ t: quiet ? 'quiet' : 'p', text });
export const bullets = (items: string[], style: 'bullets' | 'checks' = 'bullets'): Block => ({ t: 'bullets', items, style });
/** A numbered list: one step a line. */
export const steps = (items: string[]): Block => ({ t: 'steps', items: items.map((title) => ({ title, text: '' })) });
export const rich = (parts: RichPart[]): Block => ({ t: 'rich', parts: parts.map((x) => (typeof x === 'string' ? { text: x } : { text: x.text, ...toOf(x.href) })) });
export const card = (c: CardItem): Block => ({ t: 'card', ...(c.icon ? { icon: c.icon } : {}), ...(c.number ? { number: c.number } : {}), ...toOf(c.href), blocks: [
  ...(c.image ? [{ t: 'image', src: c.image, alt: '', ratio: 16 / 9 } as Block] : []), ...(c.badge ? [{ t: 'badges', items: [{ text: c.badge }] } as Block] : []), h3(c.title), ...(c.body ? [p(c.body)] : [])] });
export const cards = (items: CardItem[]): Block[] => items.map(card);
export const links = (items: Array<{ label: string; href: string; detail?: string }>, title?: string): Block =>
  ({ t: 'list', ...(title ? { title } : {}), items: items.map((l) => ({ id: l.href + l.label, title: l.label, ...(l.detail ? { detail: l.detail } : {}), ...toOf(l.href) })) });
/** A titled box with a sentence and buttons: the closing call to action of a page. */
export const cta = (title: string, body: string | undefined, list: Cta[]): Block => ({ t: 'panel', title, blocks: [...(body ? [p(body, false)] : []), ...buttons(list)] });
export const section = (eyebrow: string | undefined, title: string, lead?: string): Block => ({ t: 'section', title, ...(lead ? { lead } : {}), ...(eyebrow ? { eyebrow } : {}) });
/** A part only the app draws: a form by name, the street of doors, a dark panel. Registered in the app's `custom` map. */
export const custom = (key: string, props?: Record<string, unknown>): Block => ({ t: 'custom', key, ...(props ? { props } : {}) });
/** The dark or light brand panel of the home page (exclusivity, web support, the closing call to action). */
export const brandPanel = (o: { title: string; accent?: string; body?: string; points?: Array<{ icon?: string; text: string }>; ctas?: Cta[]; dark?: boolean; logo?: boolean; tag?: string; note?: string[] }): Block =>
  custom('brandPanel', { ...o, ctas: ctas(o.ctas ?? []) });
/** The breadcrumb line above a page: each step but the last opens that page. */
export const trail = (steps: Array<[string, string?]>): Block[] => steps.length < 2 ? [] : [{ t: 'rich', parts: steps.flatMap(([text, to], i) => [...(i ? [{ text: ' / ' }] : []), { text, ...(to ? { to } : {}) }]) }];

/** A page: its blocks after the breadcrumb. The kit screen draws `title` as a heading, and each page opens with its own hero, so it stays empty. */
export const page = (path: string, steps: Array<[string, string?]>, blocks: Block[]): ViewDoc => ({ title: '', path, blocks: [...trail(steps), ...blocks] });
