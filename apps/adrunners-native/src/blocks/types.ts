// Mirrors src/features/mobile/blocks.ts in the site (the server builds these, the app draws them). Keep the kinds identical.
export type Href = string;
export interface Cta { label: string; href: Href; kind?: 'primary' | 'quiet' }
export interface CardItem { title: string; body?: string; image?: string; href?: Href; badge?: string; icon?: string; number?: string }
export type RichPart = string | { href: Href; text: string }
export type Block =
  | { kind: 'hero'; eyebrow?: string; title: string; lead?: string; image?: string; alt?: string; ctas?: Cta[] }
  | { kind: 'heading'; level: 2 | 3; text: string; eyebrow?: string }
  | { kind: 'text'; text: string; quiet?: boolean }
  | { kind: 'list'; style: 'bullets' | 'steps' | 'checks'; items: string[] }
  | { kind: 'cards'; items: CardItem[] }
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
  | { kind: 'rich'; parts: RichPart[]; quiet?: boolean }
  | { kind: 'showcase'; badge?: string; title: { before: string; accent: string; after: string }; lead: string; ctas: Cta[]; stats: Array<{ value: string; label: string }>; tag?: string }
  | { kind: 'marquee'; items: string[] }
  | { kind: 'section'; tag?: string; title: string; lead?: string; id?: string }
  | { kind: 'panel'; title: string; accent?: string; body?: string; points?: Array<{ icon?: string; text: string }>; ctas?: Cta[]; dark?: boolean; logo?: boolean; tag?: string; note?: string[] }
  | { kind: 'footer'; links: Array<{ label: string; href: Href }>; phone?: string; copy: string }
  | { kind: 'map'; title?: string; center: { lat: number; lng: number }; zoomKm: number; markers: Array<{ lat: number; lng: number; title: string; detail?: string; href?: Href; main?: boolean }>; credit?: string }
  | { kind: 'timeline'; items: Array<{ when: string; title: string; sub?: string; href?: Href }> };
export interface PageDoc { path: string; title: string; description?: string; trail?: Array<[string, Href?]>; blocks: Block[] }
