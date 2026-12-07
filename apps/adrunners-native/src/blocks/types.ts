// Mirrors src/features/mobile/blocks.ts in the site (the server builds these, the app draws them). Keep the kinds identical.
export type Href = string;
export interface Cta { label: string; href: Href; kind?: 'primary' | 'quiet' }
export interface CardItem { title: string; body?: string; image?: string; href?: Href; badge?: string; icon?: string }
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
  | { kind: 'timeline'; items: Array<{ when: string; title: string; sub?: string; href?: Href }> };
export interface PageDoc { path: string; title: string; description?: string; trail?: Array<[string, Href?]>; blocks: Block[] }
