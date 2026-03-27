import { createServiceClient } from '@/lib/supabase/server'
import InvoiceManager from './InvoiceManager'

export default async function AdminInvoicesPage() {
  const supabase = createServiceClient()
  const [{ data: invoices }, { data: campaigns }] = await Promise.all([
    supabase
      .from('adrunners_invoices')
      .select('*, adrunners_campaigns(campaign_number)')
      .order('created_at', { ascending: false }),
    supabase
      .from('adrunners_campaigns')
      .select('id, campaign_number, client_email')
      .not('status', 'in', '(cancelled)')
      .order('created_at', { ascending: false }),
  ])

  return (
    <div>
      <h1 className="mb-6 font-display text-2xl font-extrabold text-black">Invoices</h1>
      <InvoiceManager invoices={invoices ?? []} campaigns={campaigns ?? []} />
    </div>
  )
}
