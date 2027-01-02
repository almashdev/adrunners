import { Star } from 'lucide-react'
import { publicReviews } from '@/server/reviews'
import { REVIEWS, reviewLine } from './home-copy'
import { card, Section, SectionHead, TextLink } from './Parts'
import { reviewFrom, type PublicReview } from './review-words'

const Stars = ({ n }: { n: number }) => <p className="flex gap-0.5" role="img" aria-label={`${n} out of 5 stars`}>{[1, 2, 3, 4, 5].map((i) => <Star key={i} aria-hidden="true" className={`size-5 ${i <= n ? 'fill-brand text-brand-dark' : 'text-black/25'}`} />)}</p>
export const ReviewCards = ({ rows }: { rows: PublicReview[] }) => (
  <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3" data-testid="public-reviews">{rows.map((r, i) => (
    <li key={i} className={card}><Stars n={r.rating} />{r.body && <p className="mt-3 whitespace-pre-wrap break-words text-base text-black">{r.body}</p>}<p className="mt-3 text-sm text-mid">{reviewFrom(r)}</p></li>))}</ul>)

/** On the home page: the newest three. Nothing at all while no review is published. */
export async function HomeReviews() {
  const r = await publicReviews()
  if (!r) return null
  return <Section id="reviews" tone="white"><SectionHead tag={REVIEWS.tag} title={REVIEWS.title} lead={reviewLine(r)}><TextLink href="/reviews">{REVIEWS.cta}</TextLink></SectionHead><div className="mt-7"><ReviewCards rows={r.rows.slice(0, 3)} /></div></Section>
}
