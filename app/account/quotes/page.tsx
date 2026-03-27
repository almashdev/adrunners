import { createClient } from '@/lib/supabase/server'
import QuoteActions from './QuoteActions'

const STATUS_COLORS: Record<string, string> = {
  pending: 'bg-gray-100 text-gray-500',
  sent: 'bg-blue-100 text-blue-700',
  accepted: 'bg-green-100 text-green-700',
  declined: 'bg-red-100 text-red-700',
}

export default async function AccountQuotesPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const { data: quotes } = await supabase
    .from('adrunners_quotes')
    .select('*')
    .eq('client_email', user!.email!)
    .order('created_at', { ascending: false })

  return (
    <div>
      <h1 className="mb-6 font-display text-2xl font-extrabold text-black">Quotes</h1>

      <div className="space-y-4">
        {(quotes ?? []).map((q) => (
          <div key={q.id} className="rounded-xl border border-border bg-white p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_COLORS[q.status] ?? 'bg-gray-100 text-gray-500'}`}>
                    {q.status}
                  </span>
                  {q.valid_until && q.status === 'sent' && (
                    <span className="text-xs text-mid">Valid until {q.valid_until}</span>
                  )}
                </div>
                <p className="mt-2 text-sm text-mid capitalize">
                  {q.campaign_type ?? 'Campaign'} — {q.format ?? 'TBD'}
                  {q.quantity && ` (${q.quantity.toLocaleString()} units)`}
                </p>
                {q.notes && <p className="mt-1 text-sm text-mid">{q.notes}</p>}
              </div>
              {q.quoted_amount_cad && (
                <p className="font-display text-2xl font-extrabold text-black">
                  <span className="text-orange">$</span>{Number(q.quoted_amount_cad).toLocaleString()}
                </p>
              )}
            </div>
            {q.status === 'sent' && <QuoteActions quoteId={q.id} />}
          </div>
        ))}

        {(quotes ?? []).length === 0 && (
          <div className="rounded-xl border border-dashed border-border bg-white px-8 py-12 text-center">
            <p className="text-mid">No quotes yet.</p>
          </div>
        )}
      </div>
    </div>
  )
}
