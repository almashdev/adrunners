import { requireAdminCookie } from '@/lib/admin-auth'
import { createServiceClient } from '@/lib/supabase/server'
import { notifyEmail } from '@/lib/notify'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const deny = await requireAdminCookie()
  if (deny) return deny

  const { id } = await params
  const supabase = createServiceClient()
  const { data, error } = await supabase
    .from('adrunners_campaigns')
    .select('*')
    .eq('id', id)
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const deny = await requireAdminCookie()
  if (deny) return deny

  const { id } = await params
  const body = await request.json()
  const supabase = createServiceClient()

  const { data: existing } = await supabase
    .from('adrunners_campaigns')
    .select('status, client_email')
    .eq('id', id)
    .single()

  const { data, error } = await supabase
    .from('adrunners_campaigns')
    .update({ ...body, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // Notify client on status change
  if (body.status && existing && body.status !== existing.status) {
    const emailType =
      body.status === 'complete' ? 'campaign_completed' : 'campaign_status_update'
    await notifyEmail(emailType, existing.client_email, {
      campaign: data,
      new_status: body.status,
    })
  }

  return NextResponse.json(data)
}
