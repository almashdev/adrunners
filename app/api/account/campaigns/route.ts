import { createClient, createServiceClient } from '@/lib/supabase/server'
import { notifyEmail } from '@/lib/notify'
import { NextRequest, NextResponse } from 'next/server'

export async function POST(request: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await request.json()
  const service = createServiceClient()

  // Ensure client record exists
  const { data: existing } = await service
    .from('adrunners_clients')
    .select('id')
    .eq('email', user.email!)
    .single()

  if (!existing) {
    await service.from('adrunners_clients').insert({
      auth_user_id: user.id,
      email: user.email!,
    })
  }

  const { data: campaign, error } = await service
    .from('adrunners_campaigns')
    .insert({
      client_email: user.email!,
      status: 'received',
      artwork_status: body.artwork_url ? 'uploaded' : 'pending',
      ...body,
    })
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  await notifyEmail('campaign_order_received', user.email!, { campaign })

  return NextResponse.json(campaign, { status: 201 })
}
