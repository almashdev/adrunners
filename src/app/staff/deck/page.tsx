import '@almash/kit/learn/learn.css';
import { DeckView } from '@almash/kit/learn/ui';
import { requireLearnAdmin } from '@/features/learn/server';
import { LEARN } from '@/features/learn/server';
import { deck } from '@/content/deck';
import { investorUpdates } from '@/content/investor-updates';

// The investor deck (Owner and Admin): slides from src/content/deck.ts, updates generated from docs/releases.
export const metadata = { title: 'Investor deck', robots: { index: false, follow: false } };
export default async function DeckPage() {
  await requireLearnAdmin(LEARN.deck);
  return <DeckView deck={deck} updates={investorUpdates} />;
}
