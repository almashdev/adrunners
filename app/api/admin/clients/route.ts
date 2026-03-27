import { requireAdminCookie } from '@/lib/admin-auth'
import { createServiceClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

export async function GET() {
  const deny = await requireAdminCookie()
  if (deny) return deny

  const supabase = createServiceClient()
  const { data, error } = await supabase
    .from('adrunners_clients')
    .select('*, adrunners_campaigns(id, campaign_number, status, total_cad)')
    .order('created_at', { ascending: false })

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data ?? [])
}
