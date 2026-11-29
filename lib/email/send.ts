import { SESv2Client, SendEmailCommand, type SendEmailCommandInput } from "@aws-sdk/client-sesv2"

// One sender for the site. Amazon SES is the default. The Resend path is the
// one the almash build uses (lib/brand-email.ts); it runs only when
// EMAIL_PROVIDER=resend. Both take and return the same shapes.

export interface EmailMessage {
  from: string
  to: string
  replyTo?: string
  subject: string
  html: string
  text?: string
}

export interface SendResult {
  provider: "ses" | "resend"
  id?: string
  error?: string
}

export type SesSend = (input: SendEmailCommandInput) => Promise<{ MessageId?: string }>

type Env = Record<string, string | undefined>

let sesClient: SESv2Client | undefined

function defaultSesSend(env: Env): SesSend {
  // Credentials come from AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY in the server env.
  const region = env.SES_REGION ?? env.AWS_REGION
  if (!region) throw new Error("Missing env var: SES_REGION")
  sesClient ??= new SESv2Client({ region })
  const client = sesClient
  return (input) => client.send(new SendEmailCommand(input))
}

export function sesInput(msg: EmailMessage): SendEmailCommandInput {
  return {
    FromEmailAddress: msg.from,
    Destination: { ToAddresses: [msg.to] },
    ReplyToAddresses: msg.replyTo ? [msg.replyTo] : undefined,
    Content: {
      Simple: {
        Subject: { Data: msg.subject, Charset: "UTF-8" },
        Body: {
          Html: { Data: msg.html, Charset: "UTF-8" },
          ...(msg.text ? { Text: { Data: msg.text, Charset: "UTF-8" } } : {}),
        },
      },
    },
  }
}

/** Sends one email. Never throws: a failure comes back as `error`. */
export async function sendEmail(
  msg: EmailMessage,
  opts: { env?: Env; sesSend?: SesSend } = {}
): Promise<SendResult> {
  const env = opts.env ?? process.env
  if (env.EMAIL_PROVIDER === "resend") {
    try {
      if (!env.RESEND_API_KEY) throw new Error("Missing env var: RESEND_API_KEY")
      const { Resend } = await import("resend")
      const { data, error } = await new Resend(env.RESEND_API_KEY).emails.send({
        from: msg.from,
        to: msg.to,
        replyTo: msg.replyTo,
        subject: msg.subject,
        html: msg.html,
        text: msg.text,
      })
      if (error) return { provider: "resend", error: error.message }
      return { provider: "resend", id: data?.id }
    } catch (err) {
      return { provider: "resend", error: err instanceof Error ? err.message : String(err) }
    }
  }
  try {
    const send = opts.sesSend ?? defaultSesSend(env)
    const out = await send(sesInput(msg))
    return { provider: "ses", id: out.MessageId }
  } catch (err) {
    return { provider: "ses", error: err instanceof Error ? err.message : String(err) }
  }
}
