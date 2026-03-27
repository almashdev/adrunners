import { createClient, createServiceClient } from '@/lib/supabase/server'
import { notifyEmail } from '@/lib/notify'
import { NextRequest, NextResponse } from 'next/server'

export async function POST(request: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const formData = await request.formData()
  const file = formData.get('file') as File | null
  const campaign_id = formData.get('campaign_id') as string | null

  if (!file || !campaign_id) {
    return NextResponse.json({ error: 'file and campaign_id required' }, { status: 400 })
  }

  const service = createServiceClient()

  // Verify campaign belongs to this user
  const { data: campaign } = await service
    .from('adrunners_campaigns')
    .select('id, client_email')
    .eq('id', campaign_id)
    .eq('client_email', user.email!)
    .single()

  if (!campaign) return NextResponse.json({ error: 'Campaign not found' }, { status: 404 })

  const ext = file.name.split('.').pop()
  const path = `${campaign_id}/${Date.now()}.${ext}`

  const { error: uploadError } = await service.storage
    .from('adrunners-artwork')
    .upload(path, file, { upsert: true })

  if (uploadError) return NextResponse.json({ error: uploadError.message }, { status: 500 })

  const { data: urlData } = service.storage.from('adrunners-artwork').getPublicUrl(path)

  const { data: updated, error } = await service
    .from('adrunners_campaigns')
    .update({ artwork_url: urlData.publicUrl, artwork_status: 'uploaded' })
    .eq('id', campaign_id)
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  await notifyEmail('campaign_artwork_uploaded', user.email!, { campaign: updated })

  return NextResponse.json(updated)
}
