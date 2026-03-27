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

  const updates: Record<string, unknown> = { ...body }
  if (body.status === 'paid' && !body.paid_at) {
    updates.paid_at = new Date().toISOString()
  }

  const { data, error } = await supabase
    .from('adrunners_invoices')
    .update(updates)
    .eq('id', id)
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  if (body.status === 'sent' && data.client_email) {
    await notifyEmail('invoice_sent', data.client_email, { invoice: data })
  }

  return NextResponse.json(data)
}
