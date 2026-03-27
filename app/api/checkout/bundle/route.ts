import { createClient } from '@/lib/supabase/server'
import { stripe } from '@/lib/stripe'
import { NextRequest, NextResponse } from 'next/server'

export async function POST(request: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { bundle_id } = await request.json()
  if (!bundle_id) return NextResponse.json({ error: 'bundle_id required' }, { status: 400 })

  const { data: bundle } = await supabase
    .from('adrunners_bundles')
    .select('*')
    .eq('id', bundle_id)
    .eq('active', true)
    .single()

  if (!bundle) return NextResponse.json({ error: 'Bundle not found' }, { status: 404 })
  if (!bundle.stripe_price_id) return NextResponse.json({ error: 'Bundle not configured for checkout' }, { status: 400 })

  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    line_items: [{ price: bundle.stripe_price_id, quantity: 1 }],
    customer_email: user.email,
    metadata: { bundle_id, user_id: user.id, client_email: user.email ?? '' },
    success_url: `${process.env.NEXT_PUBLIC_APP_URL}/account?bundle_success=1`,
    cancel_url: `${process.env.NEXT_PUBLIC_APP_URL}/account/order`,
  })

  return NextResponse.json({ url: session.url })
}
