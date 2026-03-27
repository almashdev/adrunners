import { createServiceClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

export const revalidate = 60

export async function GET() {
  const supabase = createServiceClient()
  const { data, error } = await supabase
    .from('adrunners_pricing_rules')
    .select('*')
    .eq('active', true)
    .order('type')

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json(data ?? [])
}
