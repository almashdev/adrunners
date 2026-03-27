import { createClient, createServiceClient } from '@/lib/supabase/server'
import { notFound } from 'next/navigation'
import ArtworkUpload from './ArtworkUpload'

const STATUS_ORDER = ['received', 'artwork_review', 'printing', 'distributing', 'complete']

export default async function AccountCampaignDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ ordered?: string }>
}) {
  const { id } = await params
  const { ordered } = await searchParams

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const { data: campaign } = await supabase
    .from('adrunners_campaigns')
    .select('*')
    .eq('id', id)
    .eq('client_email', user!.email!)
    .single()

  if (!campaign) notFound()

  const statusIdx = STATUS_ORDER.indexOf(campaign.status)

  return (
    <div>
      {ordered && (
        <div className="mb-6 rounded-xl border border-green-200 bg-green-50 px-5 py-4 text-sm text-green-700">
          Order submitted! We&apos;ll be in touch soon.
        </div>
      )}

      <p className="text-sm text-mid">Campaign</p>
      <h1 className="font-display text-2xl font-extrabold text-black">
        {campaign.campaign_number ?? 'Processing'}
      </h1>

      {/* Status timeline */}
      <div className="mt-6 rounded-xl border border-border bg-white p-6">
        <h2 className="mb-4 font-display text-base font-bold text-black">Status</h2>
        {campaign.status !== 'cancelled' ? (
          <>
            <div className="flex items-center gap-0 overflow-x-auto pb-2">
              {STATUS_ORDER.map((s, i) => (
                <div key={s} className="flex items-center">
                  <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                    s === campaign.status ? 'bg-orange text-white' :
                    i < statusIdx ? 'bg-black text-white' :
                    'border border-border bg-cream text-mid'
                  }`}>
                    {i < statusIdx ? '✓' : i + 1}
                  </div>
                  <span className={`mx-1.5 whitespace-nowrap text-xs ${s === campaign.status ? 'font-semibold text-black' : 'text-mid'}`}>
                    {s.replace('_', ' ')}
                  </span>
                  {i < STATUS_ORDER.length - 1 && <div className="mx-1 h-px w-6 shrink-0 bg-border" />}
                </div>
              ))}
            </div>
            <div className="mt-3 h-2 w-full rounded-full bg-cream">
              <div className="h-2 rounded-full bg-orange transition-all"
                style={{ width: `${Math.min(100, ((statusIdx + 1) / STATUS_ORDER.length) * 100)}%` }} />
            </div>
          </>
        ) : (
          <span className="rounded-full bg-gray-100 px-3 py-1 text-sm font-medium text-gray-500">Cancelled</span>
        )}
      </div>

      {/* Details */}
      <div className="mt-4 rounded-xl border border-border bg-white p-6">
        <h2 className="mb-4 font-display text-base font-bold text-black">Details</h2>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
          {[
            ['Type', campaign.campaign_type],
            ['Format', campaign.format ?? '-'],
            ['Quantity', campaign.quantity?.toLocaleString() ?? '-'],
            ['Total', campaign.total_cad ? `$${Number(campaign.total_cad).toLocaleString()}` : '-'],
            ['Ordered', new Date(campaign.created_at).toLocaleDateString('en-CA')],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-mid">{label}</dt>
              <dd className="font-medium text-black">{value}</dd>
            </div>
          ))}
        </dl>
        {campaign.notes && (
          <div className="mt-4 rounded-lg bg-cream p-3 text-sm text-mid">
            <strong className="text-black">Notes:</strong> {campaign.notes}
          </div>
        )}
      </div>

      {/* Artwork */}
      <div className="mt-4 rounded-xl border border-border bg-white p-6">
        <h2 className="mb-4 font-display text-base font-bold text-black">Artwork</h2>
        <div className="mb-3 flex items-center gap-2">
          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${
            campaign.artwork_status === 'approved' ? 'bg-green-100 text-green-700' :
            campaign.artwork_status === 'rejected' ? 'bg-red-100 text-red-700' :
            campaign.artwork_status === 'uploaded' ? 'bg-blue-100 text-blue-700' :
            'bg-yellow-100 text-yellow-700'
          }`}>
            {campaign.artwork_status}
          </span>
          {campaign.artwork_status === 'rejected' && (
            <p className="text-sm text-red-600">Your artwork was rejected. Please upload a new file.</p>
          )}
        </div>
        {(campaign.artwork_status === 'pending' || campaign.artwork_status === 'rejected') && (
          <ArtworkUpload campaignId={campaign.id} />
        )}
      </div>
    </div>
  )
}
