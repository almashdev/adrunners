// A published review as anybody reads it (app.reviews_public, 0204): no name of a person or a business.
export interface PublicReview { rating: number; area: string | null; industry: string | null; on: string; body: string | null }
export interface PublicReviews { average: number; count: number; shown: number; rows: PublicReview[] }
/** Said before somebody sends a review. The app says the same (screens/account/request.tsx). */
export const REVIEW_NOTE = 'We may show a review on our website with your area and industry, never with your name.'
export const reviewFrom = (r: PublicReview): string => `${r.industry ?? 'A business'}${r.area ? ` in ${r.area}` : ''}, ${new Date(`${r.on}T12:00:00Z`).toLocaleDateString('en-CA', { month: 'long', year: 'numeric', timeZone: 'UTC' })}`
