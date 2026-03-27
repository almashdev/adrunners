import { createServiceClient } from '@/lib/supabase/server'
import InventoryManager from './InventoryManager'

export default async function AdminInventoryPage() {
  const supabase = createServiceClient()
  const [{ data: inventory }, { data: zones }] = await Promise.all([
    supabase
      .from('adrunners_inventory')
      .select('*, adrunners_zones(name)')
      .order('created_at', { ascending: false }),
    supabase.from('adrunners_zones').select('id, name').eq('active', true).order('name'),
  ])

  return (
    <div>
      <h1 className="mb-6 font-display text-2xl font-extrabold text-black">Inventory</h1>
      <InventoryManager inventory={inventory ?? []} zones={zones ?? []} />
    </div>
  )
}
