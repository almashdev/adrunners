import { createServiceClient } from '@/lib/supabase/server'
import { notFound } from 'next/navigation'
import CampaignActions from './CampaignActions'

const STATUSES = ['received', 'artwork_review', 'printing', 'distributing', 'complete', 'cancelled']

export default async function AdminCampaignDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const supabase = createServiceClient()

  const { data: campaign } = await supabase
    .from('adrunners_campaigns')
    .select('*')
    .eq('id', id)
    .single()

  if (!campaign) notFound()

  // Generate signed URL for artwork if present
  let artworkSignedUrl: string | null = null
  if (campaign.artwork_url) {
    const path = campaign.artwork_url.split('/adrunners-artwork/')[1]
    if (path) {
      const { data } = await supabase.storage
        .from('adrunners-artwork')
        .createSignedUrl(path, 3600)
      artworkSignedUrl = data?.signedUrl ?? null
    }
  }

  const statusIndex = STATUSES.indexOf(campaign.status)

  return (
    <div>
      <div className="mb-6">
        <p className="text-sm text-mid">Campaign</p>
        <h1 className="font-display text-2xl font-extrabold text-black">
          {campaign.campaign_number ?? 'Pending Number'}
        </h1>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        {/* Main details */}
        <div className="space-y-6">
          {/* Status timeline */}
          <div className="rounded-xl border border-border bg-white p-6">
            <h2 className="mb-4 font-display text-base font-bold text-black">Status Timeline</h2>
            <div className="flex items-center gap-0">
              {STATUSES.filter(s => s !== 'cancelled').map((s, i, arr) => (
                <div key={s} className="flex items-center">
                  <div className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold ${
                    s === campaign.status ? 'bg-orange text-white' :
                    STATUSES.indexOf(s) < statusIndex ? 'bg-black text-white' :
                    'bg-cream text-mid border border-border'
                  }`}>
                    {i + 1}
                  </div>
                  <span className={`mx-1 text-xs ${s === campaign.status ? 'font-semibold text-black' : 'text-mid'}`}>
                    {s.replace('_', ' ')}
                  </span>
                  {i < arr.length - 1 && <div className="mx-1 h-px w-4 bg-border" />}
                </div>
              ))}
            </div>
          </div>

          {/* Campaign info */}
          <div className="rounded-xl border border-border bg-white p-6">
            <h2 className="mb-4 font-display text-base font-bold text-black">Campaign Details</h2>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
              {[
                ['Client Email', campaign.client_email],
                ['Type', campaign.campaign_type],
                ['Format', campaign.format ?? '-'],
                ['Quantity', campaign.quantity?.toLocaleString() ?? '-'],
                ['Total', campaign.total_cad ? `$${Number(campaign.total_cad).toLocaleString()}` : '-'],
                ['Created', new Date(campaign.created_at).toLocaleDateString('en-CA')],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs text-mid">{label}</dt>
                  <dd className="font-medium text-black">{value}</dd>
                </div>
              ))}
            </dl>
            {campaign.zones && (
              <div className="mt-4">
                <dt className="text-xs text-mid">Zones</dt>
                <dd className="mt-1 flex flex-wrap gap-1">
                  {(campaign.zones as { zone_name: string }[]).map((z) => (
                    <span key={z.zone_name} className="rounded-full bg-cream px-2 py-0.5 text-xs">
                      {z.zone_name}
                    </span>
                  ))}
                </dd>
              </div>
            )}
            {campaign.notes && (
              <div className="mt-4 rounded-lg bg-cream p-3 text-sm text-mid">
                <span className="font-medium text-black">Notes: </span>{campaign.notes}
              </div>
            )}
          </div>

          {/* Artwork */}
          <div className="rounded-xl border border-border bg-white p-6">
            <h2 className="mb-4 font-display text-base font-bold text-black">Artwork</h2>
            <div className="flex items-center gap-3">
              <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                campaign.artwork_status === 'approved' ? 'bg-green-100 text-green-700' :
                campaign.artwork_status === 'rejected' ? 'bg-red-100 text-red-700' :
                campaign.artwork_status === 'uploaded' ? 'bg-blue-100 text-blue-700' :
                'bg-gray-100 text-gray-500'
              }`}>
                {campaign.artwork_status}
              </span>
              {artworkSignedUrl && (
                <a
                  href={artworkSignedUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm text-orange hover:underline"
                >
                  Download Artwork
                </a>
              )}
            </div>
          </div>
        </div>

        {/* Actions sidebar */}
        <CampaignActions campaign={campaign} />
      </div>
    </div>
  )
}
