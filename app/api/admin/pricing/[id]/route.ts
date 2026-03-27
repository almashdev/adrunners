import { requireAdminCookie } from '@/lib/admin-auth'
import { createServiceClient } from '@/lib/supabase/server'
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
    .from('adrunners_pricing_rules')
    .update(body)
    .eq('id', id)
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const deny = await requireAdminCookie()
  if (deny) return deny

  const { id } = await params
  const supabase = createServiceClient()
  const { error } = await supabase
    .from('adrunners_pricing_rules')
    .delete()
    .eq('id', id)

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
