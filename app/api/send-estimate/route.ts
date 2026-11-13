import { NextResponse } from 'next/server'
import { Resend } from 'resend'

// NOTE: adrunners.ca must be verified in your Resend dashboard before emails will send.
// See: https://resend.com/docs/dashboard/domains/introduction

interface EstimateConfig {
  tab: string
  size?: string
  color?: string
  sides?: string
  paper?: string
  printQuantity?: number
  areas?: string[]
  distQuantity?: number
  frequency?: string
  printPrice: number
  distPrice: number
  bundleDiscount: number
  total: number
}

export async function POST(request: Request) {
  const resend = new Resend(process.env.RESEND_API_KEY)
  try {
    const body = await request.json()
    const { name, businessName, email, phone, config } = body as {
      name: string
      businessName: string
      email: string
      phone?: string
      config: EstimateConfig
    }

    // Validate required fields
    if (!name || !businessName || !email) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      )
    }

    // Build config summary
    const configLines: string[] = [
      `Service Type: ${config.tab}`,
    ]

    if (config.size) configLines.push(`Size: ${config.size}`)
    if (config.color) configLines.push(`Colour: ${config.color}`)
    if (config.sides) configLines.push(`Sides: ${config.sides}`)
    if (config.paper) configLines.push(`Paper Stock: ${config.paper}`)
    if (config.printQuantity) configLines.push(`Print Quantity: ${config.printQuantity.toLocaleString()}`)
    if (config.areas && config.areas.length > 0) configLines.push(`Areas: ${config.areas.join(', ')}`)
    if (config.distQuantity) configLines.push(`Distribution Quantity: ${config.distQuantity.toLocaleString()}`)
    if (config.frequency) configLines.push(`Frequency: ${config.frequency}`)

    configLines.push('')
    if (config.printPrice > 0) configLines.push(`Printing: $${config.printPrice.toLocaleString()}`)
    if (config.distPrice > 0) configLines.push(`Distribution: $${config.distPrice.toLocaleString()}`)
    if (config.bundleDiscount > 0) configLines.push(`Bundle Discount: -$${config.bundleDiscount.toLocaleString()}`)
    configLines.push(`Estimated Total: $${config.total.toLocaleString()}`)

    const configSummary = configLines.join('\n')

    // Email content
    const emailHtml = `
      <h2>New Estimate Inquiry</h2>
      
      <h3>Contact Details</h3>
      <p><strong>Name:</strong> ${name}</p>
      <p><strong>Business Name:</strong> ${businessName}</p>
      <p><strong>Email:</strong> ${email}</p>
      <p><strong>Phone:</strong> ${phone || 'Not provided'}</p>
      
      <h3>Campaign Configuration</h3>
      <pre style="background: #f0f7fd; padding: 16px; border-radius: 8px; font-family: monospace; border-left: 3px solid #2B92D9;">
${configSummary}
      </pre>
    `

    const emailText = `
New Estimate Inquiry

Contact Details
---------------
Name: ${name}
Business Name: ${businessName}
Email: ${email}
Phone: ${phone || 'Not provided'}

Campaign Configuration
----------------------
${configSummary}
    `.trim()

    await resend.emails.send({
      from: 'AdRunners <sales@adrunners.ca>',
      to: process.env.CONTACT_EMAIL || 'sales@adrunners.ca',
      replyTo: email,
      subject: `New Estimate Inquiry - ${businessName}`,
      html: emailHtml,
      text: emailText,
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Estimate form error:', error)
    return NextResponse.json(
      { error: 'Failed to send estimate' },
      { status: 500 }
    )
  }
}
