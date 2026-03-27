import { requireAdminCookie } from '@/lib/admin-auth'
import { createServiceClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(request: NextRequest) {
  const deny = await requireAdminCookie()
  if (deny) return deny

  const zone_id = new URL(request.url).searchParams.get('zone_id')
  const supabase = createServiceClient()
  let query = supabase
    .from('adrunners_inventory')
    .select('*, adrunners_zones(name)')
    .order('created_at', { ascending: false })

  if (zone_id) query = query.eq('zone_id', zone_id)

  const { data, error } = await query
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data ?? [])
}

export async function POST(request: NextRequest) {
  const deny = await requireAdminCookie()
  if (deny) return deny

  const body = await request.json()
  const supabase = createServiceClient()
  const { data, error } = await supabase
    .from('adrunners_inventory')
    .insert(body)
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data, { status: 201 })
}
