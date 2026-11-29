// This site's forms: server-side validation and the confirmation words.
// The contact form (components/ContactForm.tsx) and the estimate modal
// (components/EstimateModal.tsx) post the almash contact payload (name,
// email, phone, inquiry, form_data) plus `form` to /api/contact.
import { z } from "zod"
import { isHoneypotFilled } from "@/lib/honeypot"
import { saveLead, type ConfirmationWords, type LeadDeps, type LeadResult } from "@/lib/leads"
import { stripControl } from "@/lib/text"

/** A single-line field: control characters become spaces before validation. */
const line = <T extends z.ZodTypeAny>(schema: T) =>
  z.preprocess((v) => (typeof v === "string" ? stripControl(v) : v), schema)
const optionalText = (max: number) => line(z.string().trim().max(max).optional().default(""))
const multiline = (max: number) => z.string().trim().max(max).optional().default("")
const amount = z.number().finite().min(0).max(10_000_000)
const count = z.number().int().min(0).max(10_000_000).optional()

const base = {
  name: line(z.string().trim().min(1, "Name is required").max(200)),
  email: line(z.string().trim().toLowerCase().email("Enter a valid email").max(254)),
  phone: optionalText(40),
}
const businessName = line(z.string().trim().min(1, "Business name is required").max(200))

export const contactSchema = z.discriminatedUnion("form", [
  z.object({
    form: z.literal("campaign_inquiry"),
    ...base,
    inquiry: multiline(5000),
    form_data: z.object({ businessName, service: line(z.string().trim().min(1, "Choose a service").max(100)) }),
  }),
  z.object({
    form: z.literal("estimate"),
    ...base,
    inquiry: optionalText(200),
    form_data: z.object({
      businessName,
      tab: line(z.string().trim().min(1).max(60)),
      size: optionalText(60),
      color: optionalText(60),
      sides: optionalText(60),
      paper: optionalText(60),
      printQuantity: count,
      areas: z.array(line(z.string().trim().max(100))).max(200).optional().default([]),
      distQuantity: count,
      frequency: optionalText(60),
      printPrice: amount,
      distPrice: amount,
      bundleDiscount: amount,
      total: amount,
    }),
  }),
])

// Words copied from the almash build (lib/email-templates.ts, adrunners confirmation).
const WORDS: ConfirmationWords = {
  subject: "Thanks for reaching out to AdRunners!",
  intro: "Thanks for reaching out to AdRunners. We have received your inquiry and will follow up shortly to discuss your campaign.",
  outro: "AdRunners handles everything from print to distribution, with industry exclusivity per drop zone. If you have questions about campaign pricing, neighbourhoods, or availability, reply to this email and we will get back to you.",
  cta: "Visit adrunners.ca",
}

const money = (n: number) => `$${n.toLocaleString("en-CA")}`

export async function submitContact(body: unknown, deps: LeadDeps): Promise<LeadResult> {
  if (isHoneypotFilled(body)) return { ok: true, id: "", emailed: false }
  const parsed = contactSchema.safeParse(body)
  if (!parsed.success) {
    return { ok: false, status: 400, error: parsed.error.issues[0]?.message ?? "Invalid form" }
  }
  const f = parsed.data
  let message = f.inquiry
  let formData: Record<string, unknown>
  if (f.form === "campaign_inquiry") {
    formData = { business: f.form_data.businessName, service: f.form_data.service }
  } else {
    const c = f.form_data
    message = ""
    formData = {
      business: c.businessName,
      service_type: c.tab,
      size: c.size,
      colour: c.color,
      sides: c.sides,
      paper: c.paper,
      print_quantity: c.printQuantity,
      areas: c.areas.join(", "),
      distribution_quantity: c.distQuantity,
      frequency: c.frequency,
      printing: c.printPrice > 0 ? money(c.printPrice) : "",
      distribution: c.distPrice > 0 ? money(c.distPrice) : "",
      bundle_discount: c.bundleDiscount > 0 ? `-${money(c.bundleDiscount)}` : "",
      estimated_total: money(c.total),
    }
  }
  return saveLead(
    { form: f.form, name: f.name, email: f.email, phone: f.phone, message, form_data: formData },
    WORDS,
    deps
  )
}
