import { requireAdminCookie } from '@/lib/admin-auth'
import { createServiceClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'

export async function GET() {
  const deny = await requireAdminCookie()
  if (deny) return deny

  const supabase = createServiceClient()
  const { data, error } = await supabase
    .from('adrunners_quotes')
    .select('*')
    .order('created_at', { ascending: false })

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data ?? [])
}
