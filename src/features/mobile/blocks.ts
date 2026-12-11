// REQ-094: a site page as native blocks. The server builds a PageDoc from the same data the website page reads; the app draws
// each block with native components (apps/adrunners-native/src/blocks, which mirrors these kinds). Pure types and checks.
export type Href = string; // a site path ("/pricing"), "tel:", "mailto:" or an https link to another site
export interface Cta { label: string; href: Href; kind?: 'primary' | 'quiet' }
export interface Card { title: string; body?: string; image?: string; href?: Href; badge?: string; icon?: string; number?: string }
export type RichPart = string | { href: Href; text: string }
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
  // Added by the site area (REQ-094), after the first fifteen: the home page's motion pieces, a paragraph with links, a section
  // header, a dark or light panel and the footer.
  | { kind: 'rich'; parts: RichPart[]; quiet?: boolean }
  | { kind: 'showcase'; badge?: string; title: { before: string; accent: string; after: string }; lead: string; ctas: Cta[]; stats: Array<{ value: string; label: string }>; tag?: string }
  | { kind: 'marquee'; items: string[] }
  | { kind: 'section'; tag?: string; title: string; lead?: string; id?: string }
  | { kind: 'panel'; title: string; accent?: string; body?: string; points?: Array<{ icon?: string; text: string }>; ctas?: Cta[]; dark?: boolean; logo?: boolean; tag?: string; note?: string[] }
  | { kind: 'footer'; links: Array<{ label: string; href: Href }>; phone?: string; copy: string }
  | { kind: 'map'; title?: string; center: { lat: number; lng: number }; zoomKm: number; markers: Array<{ lat: number; lng: number; title: string; detail?: string; href?: Href; main?: boolean }>; credit?: string }
  | { kind: 'timeline'; items: Array<{ when: string; title: string; sub?: string; href?: Href }> };
export const BLOCK_KINDS = ['hero', 'heading', 'text', 'list', 'cards', 'table', 'stats', 'bars', 'faq', 'image', 'notice', 'cta', 'links', 'form', 'divider', 'timeline', 'map', 'rich', 'showcase', 'marquee', 'section', 'panel', 'footer'] as const;

export interface PageDoc { path: string; title: string; description?: string; trail?: Array<[string, Href?]>; blocks: Block[] }

/** A path the page API accepts: a site path with plain segments, at most 200 characters. */
export const PAGE_PATH = /^\/[A-Za-z0-9_\-./~%]{0,198}$/;
export function readPagePath(v: unknown): string | null {
  if (typeof v !== 'string' || !PAGE_PATH.test(v) || v.includes('..') || v.includes('//')) return null;
  return v === '/' ? v : v.replace(/\/+$/, '');
}
