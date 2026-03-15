import { NextResponse } from 'next/server'
import { Resend } from 'resend'

// NOTE: adrunners.ca must be verified in your Resend dashboard before emails will send.
// See: https://resend.com/docs/dashboard/domains/introduction

export async function POST(request: Request) {
  const resend = new Resend(process.env.RESEND_API_KEY)
  try {
    const body = await request.json()
    const { name, businessName, email, phone, service, message } = body

    // Validate required fields
    if (!name || !businessName || !email || !service) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      )
    }

    // Email content
    const emailHtml = `
      <h2>New Campaign Inquiry</h2>
      <p><strong>Name:</strong> ${name}</p>
      <p><strong>Business Name:</strong> ${businessName}</p>
      <p><strong>Email:</strong> ${email}</p>
      <p><strong>Phone:</strong> ${phone || 'Not provided'}</p>
      <p><strong>Service Needed:</strong> ${service}</p>
      ${message ? `<p><strong>Message:</strong></p><p>${message}</p>` : ''}
    `

    const emailText = `
New Campaign Inquiry

Name: ${name}
Business Name: ${businessName}
Email: ${email}
Phone: ${phone || 'Not provided'}
Service Needed: ${service}
${message ? `Message: ${message}` : ''}
    `.trim()

    await resend.emails.send({
      from: 'AdRunners <hello@adrunners.ca>',
      to: process.env.CONTACT_EMAIL || 'hello@adrunners.ca',
      replyTo: email,
      subject: `New Campaign Inquiry - ${businessName}`,
      html: emailHtml,
      text: emailText,
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Contact form error:', error)
    return NextResponse.json(
      { error: 'Failed to send message' },
      { status: 500 }
    )
  }
}
