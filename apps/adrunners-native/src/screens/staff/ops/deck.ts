// Pure view logic for /staff/deck: the kit's DeckView slide bodies as lines of text (learn/ui.tsx SlideBody).
export type Slide =
  | { kind: 'title'; title: string; subtitle?: string; note?: string }
  | { kind: 'points'; title: string; points: string[]; note?: string }
  | { kind: 'text'; title: string; body: string; note?: string }
  | { kind: 'figures'; title: string; figures: Array<{ label: string; value: string; source: string }>; note?: string }
  | { kind: 'updates'; title: string; count?: number; note?: string };
export interface Deck { business: string; title: string; asOf?: string; slides: Slide[] }
export interface DeckUpdate { id: string; title: string; date: string | null; summary: string; points: string[] }

export function slideLines(s: Slide, updates: DeckUpdate[]): Array<{ text: string; sub?: string }> {
  switch (s.kind) {
    case 'title': return s.subtitle ? [{ text: s.subtitle }] : [];
    case 'points': return s.points.map((p) => ({ text: p }));
    case 'text': return [{ text: s.body }];
    case 'figures': return s.figures.map((f) => ({ text: `${f.label}: ${f.value}`, sub: `Source: ${f.source}` }));
    case 'updates': return updates.length ? updates.slice(0, s.count ?? 3).map((u) => ({ text: `${u.title}${u.date ? ` (${u.date})` : ''}: ${u.summary}` })) : [{ text: 'No release notes yet.' }];
  }
}
