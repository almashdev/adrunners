import { createServiceClient } from '@/lib/supabase/server'
import Link from 'next/link'

const STATUS_COLORS: Record<string, string> = {
  received: 'bg-blue-100 text-blue-700',
  artwork_review: 'bg-yellow-100 text-yellow-700',
  printing: 'bg-orange-100 text-orange-700',
  distributing: 'bg-purple-100 text-purple-700',
  complete: 'bg-green-100 text-green-700',
  cancelled: 'bg-gray-100 text-gray-500',
}

export default async function AdminCampaignsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; type?: string }>
}) {
  const { status, type } = await searchParams
  const supabase = createServiceClient()

  let query = supabase
    .from('adrunners_campaigns')
    .select('*')
    .order('created_at', { ascending: false })

  if (status) query = query.eq('status', status)
  if (type) query = query.eq('campaign_type', type)

  const { data: campaigns } = await query

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <h1 className="font-display text-2xl font-extrabold text-black">Campaigns</h1>
      </div>

      {/* Filters */}
      <div className="mb-4 flex flex-wrap gap-2">
        {[
          { label: 'All', href: '/admin/campaigns' },
          { label: 'Received', href: '/admin/campaigns?status=received' },
          { label: 'Artwork Review', href: '/admin/campaigns?status=artwork_review' },
          { label: 'Printing', href: '/admin/campaigns?status=printing' },
          { label: 'Distributing', href: '/admin/campaigns?status=distributing' },
          { label: 'Complete', href: '/admin/campaigns?status=complete' },
        ].map((f) => (
          <Link
            key={f.href}
            href={f.href}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
              (status ?? '') === (new URL(f.href, 'http://x').searchParams.get('status') ?? '')
                ? 'bg-black text-white'
                : 'bg-white border border-border text-mid hover:text-black'
            }`}
          >
            {f.label}
          </Link>
        ))}
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-white">
        <table className="w-full text-sm">
          <thead className="border-b border-border bg-cream">
            <tr>
              {['Number', 'Client', 'Type', 'Format', 'Quantity', 'Total', 'Status', 'Artwork', ''].map((h) => (
                <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-mid">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(campaigns ?? []).map((c) => (
              <tr key={c.id} className="border-b border-border last:border-0 hover:bg-cream/50">
                <td className="px-4 py-3 font-mono text-xs">{c.campaign_number ?? '-'}</td>
                <td className="px-4 py-3 text-mid max-w-[160px] truncate">{c.client_email}</td>
                <td className="px-4 py-3 capitalize">{c.campaign_type}</td>
                <td className="px-4 py-3">{c.format ?? '-'}</td>
                <td className="px-4 py-3">{c.quantity?.toLocaleString() ?? '-'}</td>
                <td className="px-4 py-3">{c.total_cad ? `$${Number(c.total_cad).toLocaleString()}` : '-'}</td>
                <td className="px-4 py-3">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_COLORS[c.status] ?? 'bg-gray-100 text-gray-500'}`}>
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
                <td className="px-4 py-3">
                  <Link href={`/admin/campaigns/${c.id}`} className="text-orange hover:underline text-xs">
                    View
                  </Link>
                </td>
              </tr>
            ))}
            {(campaigns ?? []).length === 0 && (
              <tr>
                <td colSpan={9} className="px-4 py-10 text-center text-mid">No campaigns found.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
