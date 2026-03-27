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

export default async function AccountDashboardPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const [{ data: campaigns }, { data: invoices }, { data: quotes }] = await Promise.all([
    supabase
      .from('adrunners_campaigns')
      .select('*')
      .eq('client_email', user!.email!)
      .not('status', 'in', '(complete,cancelled)')
      .order('created_at', { ascending: false })
      .limit(5),
    supabase
      .from('adrunners_invoices')
      .select('*')
      .eq('client_email', user!.email!)
      .eq('status', 'sent')
      .limit(3),
    supabase
      .from('adrunners_quotes')
      .select('*')
      .eq('client_email', user!.email!)
      .eq('status', 'sent')
      .limit(3),
  ])

  return (
    <div>
      <h1 className="font-display text-2xl font-extrabold text-black">
        Welcome back{user?.email ? `, ${user.email.split('@')[0]}` : ''}
      </h1>

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        {[
          { label: 'Active Campaigns', value: campaigns?.length ?? 0, href: '/account/campaigns' },
          { label: 'Pending Invoices', value: invoices?.length ?? 0, href: '/account/invoices', warn: (invoices?.length ?? 0) > 0 },
          { label: 'Quotes to Review', value: quotes?.length ?? 0, href: '/account/quotes', warn: (quotes?.length ?? 0) > 0 },
        ].map((s) => (
          <Link key={s.label} href={s.href}
            className={`rounded-xl border p-5 transition hover:shadow-sm ${s.warn ? 'border-orange bg-orange-light' : 'border-border bg-white'}`}>
            <p className="text-xs font-medium text-mid">{s.label}</p>
            <p className="mt-1 font-display text-3xl font-extrabold text-black">{s.value}</p>
          </Link>
        ))}
      </div>

      {/* Active campaigns */}
      {(campaigns ?? []).length > 0 && (
        <div className="mt-8">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-black">Active Campaigns</h2>
            <Link href="/account/campaigns" className="text-sm text-orange hover:underline">View all</Link>
          </div>
          <div className="space-y-3">
            {campaigns!.map((c) => (
              <Link key={c.id} href={`/account/campaigns/${c.id}`}
                className="flex items-center justify-between rounded-xl border border-border bg-white px-5 py-4 transition hover:border-orange/40 hover:shadow-sm">
                <div>
                  <p className="font-mono text-xs text-mid">{c.campaign_number ?? 'Processing'}</p>
                  <p className="mt-0.5 font-medium capitalize text-black">{c.campaign_type} — {c.format ?? 'TBD'}</p>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-medium ${STATUS_COLORS[c.status] ?? 'bg-gray-100 text-gray-500'}`}>
                  {c.status.replace('_', ' ')}
                </span>
              </Link>
            ))}
          </div>
        </div>
      )}

      {(campaigns ?? []).length === 0 && (
        <div className="mt-8 rounded-2xl border border-dashed border-border bg-white px-8 py-12 text-center">
          <p className="text-mid">No active campaigns yet.</p>
          <Link href="/account/order"
            className="mt-4 inline-block rounded-lg bg-black px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-orange">
            Place Your First Order
          </Link>
        </div>
      )}
    </div>
  )
}
