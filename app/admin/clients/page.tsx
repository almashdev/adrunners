import { createServiceClient } from '@/lib/supabase/server'
import Link from 'next/link'

export default async function AdminClientsPage() {
  const supabase = createServiceClient()
  const { data: clients } = await supabase
    .from('adrunners_clients')
    .select('*, adrunners_campaigns(id, campaign_number, status, total_cad)')
    .order('created_at', { ascending: false })

  return (
    <div>
      <h1 className="mb-6 font-display text-2xl font-extrabold text-black">Clients</h1>

      <div className="overflow-hidden rounded-xl border border-border bg-white">
        <table className="w-full text-sm">
          <thead className="border-b border-border bg-cream">
            <tr>
              {['Name', 'Email', 'Company', 'Phone', 'Campaigns', 'Total Spent', 'Joined'].map((h) => (
                <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-mid">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(clients ?? []).map((c) => {
              const campaigns = (c.adrunners_campaigns ?? []) as { id: string; campaign_number: string | null; status: string; total_cad: number | null }[]
              const totalSpent = campaigns.reduce((s, cp) => s + (cp.total_cad ?? 0), 0)
              return (
                <tr key={c.id} className="border-b border-border last:border-0 hover:bg-cream/50">
                  <td className="px-4 py-3 font-medium">{c.name ?? '-'}</td>
                  <td className="px-4 py-3 text-mid">{c.email}</td>
                  <td className="px-4 py-3 text-mid">{c.company_name ?? '-'}</td>
                  <td className="px-4 py-3 text-mid">{c.phone ?? '-'}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {campaigns.slice(0, 3).map((cp) => (
                        <Link key={cp.id} href={`/admin/campaigns/${cp.id}`}
                          className="rounded bg-cream px-1.5 py-0.5 font-mono text-xs text-orange hover:underline">
                          {cp.campaign_number ?? cp.id.slice(0, 6)}
                        </Link>
                      ))}
                      {campaigns.length > 3 && (
                        <span className="text-xs text-mid">+{campaigns.length - 3} more</span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 font-semibold">{totalSpent > 0 ? `$${totalSpent.toLocaleString()}` : '-'}</td>
                  <td className="px-4 py-3 text-mid">{new Date(c.created_at).toLocaleDateString('en-CA')}</td>
                </tr>
              )
            })}
            {(clients ?? []).length === 0 && (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-mid">No clients yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
