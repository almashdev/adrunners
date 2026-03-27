import { createServiceClient } from '@/lib/supabase/server'
import Link from 'next/link'

export default async function AdminDashboardPage() {
  const supabase = createServiceClient()

  const [
    { count: totalCampaigns },
    { count: pendingArtwork },
    { count: activeCampaigns },
    { data: recentCampaigns },
    { data: revenueData },
  ] = await Promise.all([
    supabase.from('adrunners_campaigns').select('*', { count: 'exact', head: true }),
    supabase
      .from('adrunners_campaigns')
      .select('*', { count: 'exact', head: true })
      .eq('artwork_status', 'pending')
      .not('status', 'in', '(complete,cancelled)'),
    supabase
      .from('adrunners_campaigns')
      .select('*', { count: 'exact', head: true })
      .in('status', ['printing', 'distributing', 'artwork_review']),
    supabase
      .from('adrunners_campaigns')
      .select('id, campaign_number, client_email, status, artwork_status, campaign_type, created_at')
      .order('created_at', { ascending: false })
      .limit(10),
    supabase
      .from('adrunners_campaigns')
      .select('total_cad')
      .gte('created_at', new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString())
      .not('status', 'eq', 'cancelled'),
  ])

  const revenueThisMonth =
    revenueData?.reduce((sum: number, c: { total_cad: number | null }) => sum + (c.total_cad ?? 0), 0) ?? 0

  const statusColors: Record<string, string> = {
    received: 'bg-blue-100 text-blue-700',
    artwork_review: 'bg-yellow-100 text-yellow-700',
    printing: 'bg-orange-100 text-orange-700',
    distributing: 'bg-purple-100 text-purple-700',
    complete: 'bg-green-100 text-green-700',
    cancelled: 'bg-gray-100 text-gray-500',
  }

  return (
    <div>
      <h1 className="font-display text-2xl font-extrabold text-black">Dashboard</h1>

      {/* Stats */}
      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          { label: 'Total Campaigns', value: totalCampaigns ?? 0 },
          { label: 'Pending Artwork', value: pendingArtwork ?? 0, warn: (pendingArtwork ?? 0) > 0 },
          { label: 'Active Campaigns', value: activeCampaigns ?? 0 },
          { label: 'Revenue This Month', value: `$${revenueThisMonth.toLocaleString()}` },
        ].map((stat) => (
          <div
            key={stat.label}
            className={`rounded-xl border p-5 ${stat.warn ? 'border-orange bg-orange-light' : 'border-border bg-white'}`}
          >
            <p className="text-xs font-medium text-mid">{stat.label}</p>
            <p className="mt-1 font-display text-2xl font-extrabold text-black">
              {stat.value}
            </p>
          </div>
        ))}
      </div>

      {/* Recent campaigns */}
      <div className="mt-8">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-black">Recent Campaigns</h2>
          <Link href="/admin/campaigns" className="text-sm text-orange hover:underline">
            View all
          </Link>
        </div>
        <div className="overflow-hidden rounded-xl border border-border bg-white">
          <table className="w-full text-sm">
            <thead className="border-b border-border bg-cream">
              <tr>
                {['Number', 'Client', 'Type', 'Status', 'Artwork'].map((h) => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-mid">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(recentCampaigns ?? []).map((c: {
                id: string
                campaign_number: string | null
                client_email: string
                status: string
                artwork_status: string
                campaign_type: string
              }) => (
                <tr key={c.id} className="border-b border-border last:border-0 hover:bg-cream/50">
                  <td className="px-4 py-3 font-mono text-xs">
                    <Link href={`/admin/campaigns/${c.id}`} className="text-orange hover:underline">
                      {c.campaign_number ?? 'Pending'}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-mid">{c.client_email}</td>
                  <td className="px-4 py-3 capitalize">{c.campaign_type}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${statusColors[c.status] ?? 'bg-gray-100 text-gray-500'}`}>
                      {c.status.replace('_', ' ')}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                      c.artwork_status === 'approved' ? 'bg-green-100 text-green-700' :
                      c.artwork_status === 'rejected' ? 'bg-red-100 text-red-700' :
                      c.artwork_status === 'uploaded' ? 'bg-blue-100 text-blue-700' :
                      'bg-gray-100 text-gray-500'
                    }`}>
                      {c.artwork_status}
                    </span>
                  </td>
                </tr>
              ))}
              {(recentCampaigns ?? []).length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-mid">
                    No campaigns yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
