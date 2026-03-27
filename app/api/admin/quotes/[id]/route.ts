import { requireAdminCookie } from '@/lib/admin-auth'
import { createServiceClient } from '@/lib/supabase/server'
import { notifyEmail } from '@/lib/notify'
import { NextRequest, NextResponse } from 'next/server'

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const deny = await requireAdminCookie()
  if (deny) return deny

  const { id } = await params
  const body = await request.json()
  const supabase = createServiceClient()

  const { data, error } = await supabase
    .from('adrunners_quotes')
    .update(body)
    .eq('id', id)
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // Send quote email when quoted_amount_cad is set and status → 'sent'
  if (body.status === 'sent' && data.client_email) {
    await notifyEmail('quote_sent', data.client_email, { quote: data })
  }

  return NextResponse.json(data)
}
