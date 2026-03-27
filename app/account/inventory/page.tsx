import { createClient, createServiceClient } from '@/lib/supabase/server'
import Link from 'next/link'

const FORMAT_LABEL: Record<string, string> = {
  door_hanger: 'Door Hanger', flyer: 'Flyer', postcard: 'Postcard',
}

export default async function AccountInventoryPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const service = createServiceClient()

  const [{ data: inventory }, { data: zones }] = await Promise.all([
    supabase.from('adrunners_inventory').select('*, adrunners_zones(name, city)').eq('active', true).order('slots_remaining', { ascending: true }),
    service.from('adrunners_zones').select('id, name, city').eq('active', true).order('name'),
  ])

  // Fetch zone maps for zones where client has campaigns
  const { data: clientCampaigns } = await supabase
    .from('adrunners_campaigns')
    .select('zones')
    .eq('client_email', user!.email!)

  const clientZoneIds = new Set<string>()
  ;(clientCampaigns ?? []).forEach((c) => {
    if (Array.isArray(c.zones)) {
      c.zones.forEach((z: { zone_id: string }) => clientZoneIds.add(z.zone_id))
    }
  })

  // Get signed URLs for zone maps in client's zones
  const zoneMapsWithUrls: { id: string; zone_id: string; label: string | null; file_type: string; signedUrl: string }[] = []
  if (clientZoneIds.size > 0) {
    const { data: maps } = await supabase
      .from('adrunners_zone_maps')
      .select('*')
      .in('zone_id', Array.from(clientZoneIds))

    for (const map of maps ?? []) {
      const path = map.file_url.split('/adrunners-zone-maps/')[1]
      if (path) {
        const { data } = await service.storage
          .from('adrunners-zone-maps')
          .createSignedUrl(path, 3600)
        if (data?.signedUrl) {
          zoneMapsWithUrls.push({ ...map, signedUrl: data.signedUrl })
        }
      }
    }
  }

  const grouped = (inventory ?? []).reduce<Record<string, typeof inventory>>((acc, slot) => {
    const zoneName = (slot.adrunners_zones as { name: string } | null)?.name ?? 'Unknown'
    if (!acc[zoneName]) acc[zoneName] = []
    acc[zoneName]!.push(slot)
    return acc
  }, {})

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-black">Ad Inventory</h1>
          <p className="mt-1 text-sm text-mid">Available advertising slots by zone and format.</p>
        </div>
        <Link href="/account/order"
          className="rounded-lg bg-black px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-orange">
          Place Order
        </Link>
      </div>

      {/* Zone maps */}
      {zoneMapsWithUrls.length > 0 && (
        <div className="mb-6 rounded-xl border border-border bg-white p-6">
          <h2 className="mb-3 font-display text-base font-bold text-black">Your Zone Maps</h2>
          <div className="flex flex-wrap gap-3">
            {zoneMapsWithUrls.map((m) => (
              <a key={m.id} href={m.signedUrl} target="_blank" rel="noopener noreferrer"
                className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm transition hover:border-orange hover:text-orange">
                <span>{m.file_type === 'pdf' ? '📄' : '🗺️'}</span>
                <span>{m.label ?? 'Zone Map'}</span>
              </a>
            ))}
          </div>
        </div>
      )}

      {/* Inventory by zone */}
      {Object.entries(grouped).map(([zoneName, slots]) => (
        <div key={zoneName} className="mb-6">
          <h2 className="mb-3 font-display text-lg font-bold text-black">{zoneName}</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {(slots ?? []).map((slot) => (
              <div key={slot.id}
                className={`rounded-xl border p-5 ${slot.slots_remaining === 0 ? 'border-border bg-cream opacity-70' : 'border-border bg-white'}`}>
                <div className="flex items-start justify-between">
                  <div>
                    <p className="font-semibold text-black capitalize">{FORMAT_LABEL[slot.format] ?? slot.format}</p>
                    <p className="text-xs text-mid capitalize">{slot.side} side — {slot.slot_size}</p>
                  </div>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                    slot.slots_remaining === 0 ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'
                  }`}>
                    {slot.slots_remaining === 0 ? 'Sold Out' : `${slot.slots_remaining} left`}
                  </span>
                </div>
                {slot.price_cad && (
                  <p className="mt-3 font-display text-xl font-extrabold text-black">
                    <span className="text-orange">$</span>{Number(slot.price_cad).toLocaleString()}
                  </p>
                )}
                {slot.notes && <p className="mt-1 text-xs text-mid">{slot.notes}</p>}
                {slot.slots_remaining > 0 && (
                  <Link href={`/account/order?zone_id=${slot.zone_id}&format=${slot.format}&side=${slot.side}&slot_size=${slot.slot_size}`}
                    className="mt-4 block w-full rounded-lg bg-black px-3 py-2 text-center text-xs font-semibold text-white transition hover:bg-orange">
                    Order This Slot
                  </Link>
                )}
              </div>
            ))}
          </div>
        </div>
      ))}

      {Object.keys(grouped).length === 0 && (
        <div className="rounded-xl border border-dashed border-border bg-white px-8 py-12 text-center">
          <p className="text-mid">No inventory slots available right now.</p>
        </div>
      )}
    </div>
  )
}
