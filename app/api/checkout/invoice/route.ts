import { createClient } from '@/lib/supabase/server'
import { stripe } from '@/lib/stripe'
import { NextRequest, NextResponse } from 'next/server'

export async function POST(request: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { invoice_id } = await request.json()
  if (!invoice_id) return NextResponse.json({ error: 'invoice_id required' }, { status: 400 })

  const { data: invoice } = await supabase
    .from('adrunners_invoices')
    .select('*')
    .eq('id', invoice_id)
    .eq('client_email', user.email!)
    .single()

  if (!invoice) return NextResponse.json({ error: 'Invoice not found' }, { status: 404 })
  if (invoice.status === 'paid') return NextResponse.json({ error: 'Invoice already paid' }, { status: 400 })

  const amountCents = Math.round(Number(invoice.amount_cad) * 100)

  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    line_items: [{
      price_data: {
        currency: 'cad',
        product_data: { name: `AdRunners Invoice` },
        unit_amount: amountCents,
      },
      quantity: 1,
    }],
    customer_email: user.email,
    metadata: { invoice_id, client_email: user.email ?? '' },
    success_url: `${process.env.NEXT_PUBLIC_APP_URL}/account/invoices?paid=1`,
    cancel_url: `${process.env.NEXT_PUBLIC_APP_URL}/account/invoices`,
  })

  return NextResponse.json({ url: session.url })
}
