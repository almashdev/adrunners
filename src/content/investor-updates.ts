import type { DeckUpdate } from '@almash/kit/learn'
import updates from '@/content/deck-updates.json'

/** "December 25, 2026: what changed" as its date and its title: a page that shows the note went live with it. */
const dated = (u: DeckUpdate): DeckUpdate => {
  const m = /^([A-Z][a-z]+ \d{1,2}, \d{4}): (.+)$/.exec(u.title), at = m && new Date(`${m[1]} UTC`)
  return !m || !at || Number.isNaN(at.getTime()) ? u : { ...u, date: u.date ?? at.toISOString().slice(0, 10), title: m[2]! }
}

/** The updates an investor reads: only the release notes written for a reader, which are named by their date
 *  (docs/releases/YYYY-MM-DD-*.md), and from r49 on, when every note is written for them. The older ones are the builders' own record. */
export const investorUpdates = (updates as DeckUpdate[]).filter((u) => /^(\d{4}-\d{2}-\d{2}|r(49|[5-9]\d))-/.test(u.id)).map(dated)
