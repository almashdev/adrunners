import type { DeckUpdate } from '@almash/kit/learn'
import updates from '@/content/deck-updates.json'

/** The updates an investor reads: only the release notes written for a reader, which are named by their date
 *  (docs/releases/YYYY-MM-DD-*.md), and from r49 on, when every note is written for them. The older ones are the builders' own record. */
export const investorUpdates = (updates as DeckUpdate[]).filter((u) => /^(\d{4}-\d{2}-\d{2}|r(49|[5-9]\d))-/.test(u.id))
