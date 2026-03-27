import { createClient } from '@/lib/supabase/server'
import PayInvoiceButton from './PayInvoiceButton'

const STATUS_COLORS: Record<string, string> = {
  pending: 'bg-yellow-100 text-yellow-700',
  sent: 'bg-blue-100 text-blue-700',
  paid: 'bg-green-100 text-green-700',
}

export default async function AccountInvoicesPage({
  searchParams,
}: {
  searchParams: Promise<{ paid?: string }>
}) {
  const { paid } = await searchParams
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const { data: invoices } = await supabase
    .from('adrunners_invoices')
    .select('*, adrunners_campaigns(campaign_number)')
    .eq('client_email', user!.email!)
    .order('created_at', { ascending: false })

  return (
    <div>
      <h1 className="mb-6 font-display text-2xl font-extrabold text-black">Invoices</h1>

      {paid && (
        <div className="mb-4 rounded-xl border border-green-200 bg-green-50 px-5 py-4 text-sm text-green-700">
          Payment received. Thank you!
        </div>
      )}

      <div className="space-y-4">
        {(invoices ?? []).map((inv) => (
          <div key={inv.id} className="rounded-xl border border-border bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_COLORS[inv.status] ?? 'bg-gray-100 text-gray-500'}`}>
                    {inv.status}
                  </span>
                  {(inv.adrunners_campaigns as { campaign_number: string | null } | null)?.campaign_number && (
                    <span className="font-mono text-xs text-mid">
                      {(inv.adrunners_campaigns as { campaign_number: string | null }).campaign_number}
                    </span>
                  )}
                </div>
                <p className="mt-2 font-display text-2xl font-extrabold text-black">
                  <span className="text-orange">$</span>{Number(inv.amount_cad).toLocaleString()}
                  <span className="ml-1 text-sm font-normal text-mid">CAD</span>
                </p>
                {inv.due_date && (
                  <p className="text-xs text-mid">Due {inv.due_date}</p>
                )}
                {inv.paid_at && (
                  <p className="text-xs text-green-600">Paid {new Date(inv.paid_at).toLocaleDateString('en-CA')}</p>
                )}
              </div>
              {inv.status === 'sent' && <PayInvoiceButton invoiceId={inv.id} />}
            </div>
          </div>
        ))}

        {(invoices ?? []).length === 0 && (
          <div className="rounded-xl border border-dashed border-border bg-white px-8 py-12 text-center">
            <p className="text-mid">No invoices yet.</p>
          </div>
        )}
      </div>
    </div>
  )
}
