import { createClient, createServiceClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'

export async function PATCH(request: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { name, company_name, phone } = await request.json()
  const service = createServiceClient()

  const { data, error } = await service
    .from('adrunners_clients')
    .upsert({
      email: user.email!,
      auth_user_id: user.id,
      name,
      company_name,
      phone,
    }, { onConflict: 'email' })
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}
