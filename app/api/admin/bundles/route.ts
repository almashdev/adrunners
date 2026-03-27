import { requireAdminCookie } from '@/lib/admin-auth'
import { createServiceClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'

export async function GET() {
  const deny = await requireAdminCookie()
  if (deny) return deny

  const supabase = createServiceClient()
  const { data, error } = await supabase
    .from('adrunners_bundles')
    .select('*')
    .order('created_at', { ascending: false })

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data ?? [])
}

export async function POST(request: NextRequest) {
  const deny = await requireAdminCookie()
  if (deny) return deny

  const body = await request.json()
  const supabase = createServiceClient()
  const { data, error } = await supabase
    .from('adrunners_bundles')
    .insert(body)
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data, { status: 201 })
}
