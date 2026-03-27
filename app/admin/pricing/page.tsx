import { createServiceClient } from '@/lib/supabase/server'
import PricingEditor from './PricingEditor'

export default async function AdminPricingPage() {
  const supabase = createServiceClient()
  const { data: rules } = await supabase
    .from('adrunners_pricing_rules')
    .select('*')
    .order('type')

  return (
    <div>
      <div className="mb-2">
        <h1 className="font-display text-2xl font-extrabold text-black">Pricing Rules</h1>
        <p className="mt-1 text-sm text-mid">
          These values power the public pricing calculator. Changes take effect within 60 seconds.
        </p>
      </div>
      <div className="mt-4 rounded-lg border border-orange/30 bg-orange-light px-4 py-3 text-sm text-black">
        <strong>How to use notes keys:</strong> printing sizes use <code>size_4x7</code>, color multipliers use <code>color_Full Colour</code>, quantity breaks use <code>qty_break</code> (set quantity_min), distribution base uses <code>base</code>, area multipliers use <code>area_Mississauga</code>, frequency multipliers use <code>freq_One-Time</code>, bundle discount uses type=bundle notes=<code>discount</code>.
      </div>
      <div className="mt-6">
        <PricingEditor rules={rules ?? []} />
      </div>
    </div>
  )
}
