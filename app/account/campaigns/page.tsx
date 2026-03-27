import { createClient } from '@/lib/supabase/server'
import Link from 'next/link'

const STATUS_COLORS: Record<string, string> = {
  received: 'bg-blue-100 text-blue-700',
  artwork_review: 'bg-yellow-100 text-yellow-700',
  printing: 'bg-orange-100 text-orange-700',
  distributing: 'bg-purple-100 text-purple-700',
  complete: 'bg-green-100 text-green-700',
  cancelled: 'bg-gray-100 text-gray-500',
}

const STATUS_ORDER = ['received', 'artwork_review', 'printing', 'distributing', 'complete']

export default async function AccountCampaignsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const { data: campaigns } = await supabase
    .from('adrunners_campaigns')
    .select('*')
    .eq('client_email', user!.email!)
    .order('created_at', { ascending: false })

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <h1 className="font-display text-2xl font-extrabold text-black">My Campaigns</h1>
        <Link href="/account/order"
          className="rounded-lg bg-black px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-orange">
          New Order
        </Link>
      </div>

      <div className="space-y-4">
        {(campaigns ?? []).map((c) => {
          const statusIdx = STATUS_ORDER.indexOf(c.status)
          return (
            <Link key={c.id} href={`/account/campaigns/${c.id}`}
              className="block rounded-xl border border-border bg-white p-6 transition hover:border-orange/40 hover:shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-xs text-mid">{c.campaign_number ?? 'Processing'}</p>
                  <p className="mt-0.5 font-display text-base font-bold capitalize text-black">
                    {c.campaign_type} — {c.format ?? 'TBD'}
                    {c.quantity && ` (${c.quantity.toLocaleString()} units)`}
                  </p>
                  <p className="text-xs text-mid">{new Date(c.created_at).toLocaleDateString('en-CA')}</p>
                </div>
                <div className="flex items-center gap-2">
                  {c.artwork_status === 'pending' && (
                    <span className="rounded-full bg-yellow-100 px-2 py-0.5 text-xs font-medium text-yellow-700">
                      Artwork needed
                    </span>
                  )}
                  <span className={`rounded-full px-3 py-1 text-xs font-medium ${STATUS_COLORS[c.status] ?? 'bg-gray-100 text-gray-500'}`}>
                    {c.status.replace('_', ' ')}
                  </span>
                </div>
              </div>

              {/* Progress bar */}
              {c.status !== 'cancelled' && (
                <div className="mt-4">
                  <div className="flex justify-between text-xs text-mid mb-1">
                    {STATUS_ORDER.map((s) => (
                      <span key={s} className={statusIdx >= STATUS_ORDER.indexOf(s) ? 'text-orange font-medium' : ''}>
                        {s.replace('_', ' ')}
                      </span>
                    ))}
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-cream">
                    <div
                      className="h-1.5 rounded-full bg-orange transition-all"
                      style={{ width: `${Math.min(100, ((statusIdx + 1) / STATUS_ORDER.length) * 100)}%` }}
                    />
                  </div>
                </div>
              )}
            </Link>
          )
        })}

        {(campaigns ?? []).length === 0 && (
          <div className="rounded-xl border border-dashed border-border bg-white px-8 py-12 text-center">
            <p className="text-mid">No campaigns yet.</p>
            <Link href="/account/order"
              className="mt-4 inline-block rounded-lg bg-black px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-orange">
              Place Your First Order
            </Link>
          </div>
        )}
      </div>
    </div>
  )
}
