import { requireAdminCookie } from '@/lib/admin-auth'
import { createServiceClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(request: NextRequest) {
  const deny = await requireAdminCookie()
  if (deny) return deny

  const zone_id = new URL(request.url).searchParams.get('zone_id')
  const supabase = createServiceClient()
  let query = supabase
    .from('adrunners_zone_maps')
    .select('*')
    .order('uploaded_at', { ascending: false })

  if (zone_id) query = query.eq('zone_id', zone_id)

  const { data, error } = await query
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data ?? [])
}

export async function POST(request: NextRequest) {
  const deny = await requireAdminCookie()
  if (deny) return deny

  const formData = await request.formData()
  const file = formData.get('file') as File | null
  const zone_id = formData.get('zone_id') as string
  const label = formData.get('label') as string | null

  if (!file || !zone_id) {
    return NextResponse.json({ error: 'file and zone_id required' }, { status: 400 })
  }

  const supabase = createServiceClient()
  const ext = file.name.split('.').pop()
  const path = `${zone_id}/${Date.now()}.${ext}`
  const file_type = ext === 'pdf' ? 'pdf' : 'image'

  const { error: uploadError } = await supabase.storage
    .from('adrunners-zone-maps')
    .upload(path, file, { upsert: false })

  if (uploadError) {
    return NextResponse.json({ error: uploadError.message }, { status: 500 })
  }

  const { data: urlData } = supabase.storage
    .from('adrunners-zone-maps')
    .getPublicUrl(path)

  const { data, error } = await supabase
    .from('adrunners_zone_maps')
    .insert({ zone_id, file_url: urlData.publicUrl, file_type, label })
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data, { status: 201 })
}

export async function DELETE(request: NextRequest) {
  const deny = await requireAdminCookie()
  if (deny) return deny

  const id = new URL(request.url).searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 })

  const supabase = createServiceClient()
  const { data: map } = await supabase
    .from('adrunners_zone_maps')
    .select('file_url')
    .eq('id', id)
    .single()

  if (map) {
    const path = map.file_url.split('/adrunners-zone-maps/')[1]
    await supabase.storage.from('adrunners-zone-maps').remove([path])
  }

  const { error } = await supabase
    .from('adrunners_zone_maps')
    .delete()
    .eq('id', id)

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
