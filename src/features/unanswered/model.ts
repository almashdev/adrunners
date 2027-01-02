// Unanswered desk (REQ-068): how long someone has waited, in words, and the order of the list. Pure (model.test.ts).
export function waitWords(min: number): string {
  const m = Math.max(0, Math.round(min));
  if (m < 60) return `${m} min`;
  if (m < 1440) return `${Math.floor(m / 60)} h ${m % 60} min`;
  return `${Math.floor(m / 1440)} d ${Math.floor((m % 1440) / 60)} h`;
}

/** Chats first, then missed calls, then texts, then leads; inside each, the one waiting longest first. */
const RANK = (k: string) => (k === 'chat' ? 0 : k === 'missed_call' ? 1 : k === 'text' ? 2 : 3)
export function sortUnanswered<T extends { kind: string; waiting_since: string }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => (RANK(a.kind) - RANK(b.kind)) || Date.parse(a.waiting_since) - Date.parse(b.waiting_since));
}

// ---- one answer to several people (0204)
export interface BatchRow { key: string; kind: string; name: string; preview: string | null; since: string; channel: 'email' | 'text' | null; to: string | null; send_id: string | null; first: string | null; skip: string | null }
/** The words one person gets: {name} becomes their first name, or "there" when we do not know it. */
export const batchText = (words: string, first: string | null) => words.replace(/\{name\}/gi, () => first ?? 'there');
