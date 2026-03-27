import { createClient, createServiceClient } from '@/lib/supabase/server'
import { notifyEmail } from '@/lib/notify'
import { NextRequest, NextResponse } from 'next/server'

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const { action } = await request.json() // 'accept' | 'decline'
  if (!['accept', 'decline'].includes(action)) {
    return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
  }

  const service = createServiceClient()

  // Verify quote belongs to this user
  const { data: quote } = await service
    .from('adrunners_quotes')
    .select('*')
    .eq('id', id)
    .eq('client_email', user.email!)
    .single()

  if (!quote) return NextResponse.json({ error: 'Quote not found' }, { status: 404 })

  const newStatus = action === 'accept' ? 'accepted' : 'declined'
  const { data: updated, error } = await service
    .from('adrunners_quotes')
    .update({ status: newStatus })
    .eq('id', id)
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  if (action === 'accept') {
    await notifyEmail('quote_accepted', user.email!, { quote: updated })
  }

  return NextResponse.json(updated)
}
