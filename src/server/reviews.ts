import 'server-only';
import { cache } from 'react';
import { sharedRead } from '@almash/kit/db';
import type { PublicReviews } from '@/features/site/review-words';
import { rpc } from './db';

/** The published reviews, or null while there are none. Shared like the site's data; a change by staff clears it. */
export const publicReviews = cache((): Promise<PublicReviews | null> => sharedRead('reviews_public', () => rpc<PublicReviews | null>('reviews_public')).catch(() => null));
