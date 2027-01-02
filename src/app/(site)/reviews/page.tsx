import Link from 'next/link'
import { notFound } from 'next/navigation'
import { reviews, service } from '@almash/kit/seo'
import { REVIEWS, reviewLine } from '@/features/site/home-copy'
import { Page } from '@/features/site/Page'
import { Arrow, btn } from '@/features/site/Parts'
import { ReviewCards } from '@/features/site/Reviews'
import { reviewFrom } from '@/features/site/review-words'
import { meta } from '@/lib/page-meta'
import { seo } from '@/lib/seo'
import { publicReviews } from '@/server/reviews'

const PATH = '/reviews'
export const dynamic = 'force-dynamic'
export const metadata = meta({ title: 'Reviews From Our Advertisers', path: PATH, description: 'Read what local businesses say after AdRunners printed and delivered their door hangers and flyers, with the average of every review we received.' })

// The published reviews (0214). With none the page does not exist: no empty page, no rating.
export default async function ReviewsPage() {
  const r = await publicReviews()
  if (!r) notFound()
  const ld = reviews(r.rows.map((x) => ({ rating: x.rating, body: x.body, name: reviewFrom(x).split(',')[0]!, date: x.on })), { minCount: 1 })
  const node = ld && { ...service(seo, { name: 'Door hanger and flyer printing and delivery', path: PATH, serviceType: 'Door hanger distribution' }), aggregateRating: { ...ld.aggregateRating, ratingValue: r.average, reviewCount: r.count }, review: ld.review }
  return (
    <Page tag={REVIEWS.tag} title={REVIEWS.title} trail={[['Home', '/'], ['Reviews']]} path={PATH} nodes={[node]} lead={REVIEWS.lead}>
      <p className="mb-6 font-display text-xl font-bold text-black">{reviewLine(r)}</p>
      <ReviewCards rows={r.rows} />
      <p className="mt-6 text-sm text-mid">The average counts every review we received{r.count > r.shown ? `. ${r.shown} of them ${r.shown === 1 ? 'is' : 'are'} shown here` : ''}.</p>
      <Link href="/request" className={`${btn} mt-6`}>Request a slot<Arrow /></Link>
    </Page>
  )
}
