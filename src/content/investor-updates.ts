import type { DeckUpdate } from '@almash/kit/learn'
import updates from '@/content/deck-updates.json'

/** The date stands beside the title, so "December 25, 2026: what changed" is shown as "What changed". */
const titled = (u: DeckUpdate): DeckUpdate => ({ ...u, title: u.title.replace(/^[A-Z][a-z]+ \d{1,2}, \d{4}: (.)/, (_, c: string) => c.toUpperCase()) })

/** The updates an investor reads: only the release notes written for a reader, which are named by their date
 *  (docs/releases/YYYY-MM-DD-*.md), and from r49 on, when every note is written for them. The older ones are the builders' own record. */
export const investorUpdates = (updates as DeckUpdate[]).filter((u) => /^(\d{4}-\d{2}-\d{2}|r(49|[5-9]\d))-/.test(u.id)).map(titled)
