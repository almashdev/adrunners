// REQ-094: a site page as native blocks. The server builds a PageDoc from the same data the website page reads; the app draws
// each block with native components (apps/adrunners-native/src/blocks, which mirrors these kinds). Pure types and checks.
export type Href = string; // a site path ("/pricing"), "tel:", "mailto:" or an https link to another site
export interface Cta { label: string; href: Href; kind?: 'primary' | 'quiet' }
export interface Card { title: string; body?: string; image?: string; href?: Href; badge?: string; icon?: string }
export type Block =
  | { kind: 'hero'; eyebrow?: string; title: string; lead?: string; image?: string; alt?: string; ctas?: Cta[] }
  | { kind: 'heading'; level: 2 | 3; text: string; eyebrow?: string }
  | { kind: 'text'; text: string; quiet?: boolean }
  | { kind: 'list'; style: 'bullets' | 'steps' | 'checks'; items: string[] }
  | { kind: 'cards'; items: Card[] }
  | { kind: 'table'; head: string[]; rows: string[][] }
  | { kind: 'stats'; items: Array<{ label: string; value: string; unit?: string }> }
  | { kind: 'bars'; title?: string; unit?: string; max?: number; items: Array<{ label: string; value: number; text?: string }> }
  | { kind: 'faq'; items: Array<{ q: string; a: string }> }
  | { kind: 'image'; src: string; alt: string; ratio?: number }
  | { kind: 'notice'; tone: 'ok' | 'warn' | 'bad'; text: string }
  | { kind: 'cta'; title: string; body?: string; ctas: Cta[] }
  | { kind: 'links'; title?: string; items: Array<{ label: string; href: Href; detail?: string }> }
  | { kind: 'form'; name: string; props?: Record<string, string | number | boolean | null> }
  | { kind: 'divider' }
  | { kind: 'timeline'; items: Array<{ when: string; title: string; sub?: string; href?: Href }> };
export const BLOCK_KINDS = ['hero', 'heading', 'text', 'list', 'cards', 'table', 'stats', 'bars', 'faq', 'image', 'notice', 'cta', 'links', 'form', 'divider', 'timeline'] as const;

export interface PageDoc { path: string; title: string; description?: string; trail?: Array<[string, Href?]>; blocks: Block[] }

/** A path the page API accepts: a site path with plain segments, at most 200 characters. */
export const PAGE_PATH = /^\/[A-Za-z0-9_\-./~%]{0,198}$/;
export function readPagePath(v: unknown): string | null {
  if (typeof v !== 'string' || !PAGE_PATH.test(v) || v.includes('..') || v.includes('//')) return null;
  return v === '/' ? v : v.replace(/\/+$/, '');
}
