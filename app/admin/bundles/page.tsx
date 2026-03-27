import { createServiceClient } from '@/lib/supabase/server'
import BundleManager from './BundleManager'

export default async function AdminBundlesPage() {
  const supabase = createServiceClient()
  const { data: bundles } = await supabase
    .from('adrunners_bundles')
    .select('*')
    .order('created_at', { ascending: false })

  return (
    <div>
      <h1 className="mb-6 font-display text-2xl font-extrabold text-black">Bundles</h1>
      <BundleManager bundles={bundles ?? []} />
    </div>
  )
}
