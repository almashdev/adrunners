import { createClient, createServiceClient } from '@/lib/supabase/server'
import OrderForm from './OrderForm'

export default async function AccountOrderPage({
  searchParams,
}: {
  searchParams: Promise<{ zone_id?: string; format?: string; side?: string; slot_size?: string }>
}) {
  const prefill = await searchParams
  const service = createServiceClient()

  const [{ data: zones }, { data: bundles }] = await Promise.all([
    service.from('adrunners_zones').select('id, name').eq('active', true).order('name'),
    service.from('adrunners_bundles').select('*').eq('active', true),
  ])

  return (
    <div>
      <h1 className="mb-6 font-display text-2xl font-extrabold text-black">Place Order</h1>
      <OrderForm zones={zones ?? []} bundles={bundles ?? []} prefill={prefill} />
    </div>
  )
}
