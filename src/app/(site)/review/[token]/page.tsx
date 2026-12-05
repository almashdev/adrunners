import { notFound } from 'next/navigation'
import { ReviewForm } from '@/features/pay/ReviewForm'
import { card, Page } from '@/features/site/Page'
import { meta } from '@/lib/page-meta'
import { rpc } from '@/server/db'

export const dynamic = 'force-dynamic'
export const metadata = { ...meta({ title: 'Rate Your Delivery', path: '/review', description: 'Tell AdRunners how your door hanger delivery went. It takes one tap and helps us improve.' }), robots: { index: false, follow: false } }

interface Info { number: string; area: string | null; run_date: string | null; delivered: boolean; rating: number | null; body: string | null; public_url: string | null }
// Opened from the delivered email. The long request token is the key and shows this one slot only.
export default async function ReviewPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const r = /^[0-9a-f]{64}$/.test(token) ? await rpc<Info | null>('review_get', { p_token: token }) : null
  if (!r) notFound()
  return (
    <Page tag="Your review" title="How did the delivery go?" trail={[['Home', '/'], ['Your review']]} path="/review">
      <div className={`${card} max-w-xl`} data-testid="review-page">
        <p className="mb-4 text-sm text-mid">Request {r.number}{r.area ? `, ${r.area}` : ''}</p>
        {r.rating ? <p role="status" className="font-semibold text-black">You rated this delivery {r.rating} out of 5. Thank you.</p>
          : r.delivered ? <ReviewForm token={token} />
          : <p className="text-black">Your slot is not delivered yet. We email you the moment it is, with a link to come back here.</p>}
      </div>
    </Page>
  )
}
