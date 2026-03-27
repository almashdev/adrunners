import { createServiceClient } from '@/lib/supabase/server'
import QuoteManager from './QuoteManager'

export default async function AdminQuotesPage() {
  const supabase = createServiceClient()
  const { data: quotes } = await supabase
    .from('adrunners_quotes')
    .select('*')
    .order('created_at', { ascending: false })

  return (
    <div>
      <h1 className="mb-6 font-display text-2xl font-extrabold text-black">Quotes</h1>
      <QuoteManager quotes={quotes ?? []} />
    </div>
  )
}
