import { createServiceClient } from '@/lib/supabase/server'
import ZoneManager from './ZoneManager'

export default async function AdminZonesPage() {
  const supabase = createServiceClient()
  const [{ data: zones }, { data: maps }] = await Promise.all([
    supabase.from('adrunners_zones').select('*').order('name'),
    supabase.from('adrunners_zone_maps').select('*').order('uploaded_at', { ascending: false }),
  ])

  return (
    <div>
      <h1 className="mb-6 font-display text-2xl font-extrabold text-black">Zones & Maps</h1>
      <ZoneManager zones={zones ?? []} maps={maps ?? []} />
    </div>
  )
}
