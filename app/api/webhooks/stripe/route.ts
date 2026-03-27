import { stripe } from '@/lib/stripe'
import { createServiceClient } from '@/lib/supabase/server'
import { notifyEmail } from '@/lib/notify'
import { NextRequest, NextResponse } from 'next/server'

export async function POST(request: NextRequest) {
  const body = await request.text()
  const sig = request.headers.get('stripe-signature')!

  let event: ReturnType<typeof stripe.webhooks.constructEvent> extends Promise<infer T> ? T : ReturnType<typeof stripe.webhooks.constructEvent>

  try {
    event = stripe.webhooks.constructEvent(body, sig, process.env.STRIPE_WEBHOOK_SECRET!)
  } catch (err) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 })
  }

  const supabase = createServiceClient()

  if (event.type === 'checkout.session.completed') {
    const session = event.data.object as import('stripe').Stripe.Checkout.Session
    const { bundle_id, invoice_id, client_email } = session.metadata ?? {}

    if (bundle_id && client_email) {
      // Create campaign from bundle purchase
      const { data: bundle } = await supabase
        .from('adrunners_bundles')
        .select('*')
        .eq('id', bundle_id)
        .single()

      if (bundle) {
        const { data: campaign } = await supabase
          .from('adrunners_campaigns')
          .insert({
            client_email,
            campaign_type: 'bundle',
            bundle_id,
            status: 'received',
            artwork_status: 'pending',
            total_cad: bundle.price_cad,
            stripe_payment_intent_id: session.payment_intent as string,
          })
          .select()
          .single()

        if (campaign) {
          await notifyEmail('bundle_purchased', client_email, { campaign, bundle })
        }
      }
    }

    if (invoice_id && client_email) {
      const { data: invoice } = await supabase
        .from('adrunners_invoices')
        .update({
          status: 'paid',
          paid_at: new Date().toISOString(),
          stripe_payment_intent_id: session.payment_intent as string,
        })
        .eq('id', invoice_id)
        .select()
        .single()

      if (invoice) {
        await notifyEmail('invoice_paid', client_email, { invoice })
      }
    }
  }

  return NextResponse.json({ received: true })
}
