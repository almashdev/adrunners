import assert from "node:assert/strict"
import { test } from "node:test"
import type { EmailMessage, SendResult } from "@/lib/email/send"
import { submitContact } from "@/lib/forms"
import { clientIpHash } from "@/lib/client-ip"
import { HONEYPOT_FIELD } from "@/lib/honeypot"
import { LEADS_PER_HOUR, leadUpdateSchema } from "@/lib/leads"
import { fakeDb } from "./fake-db"

// The two site forms, with the payloads they post (components/ContactForm.tsx, components/EstimateModal.tsx).
const inquiry = {
  form: "campaign_inquiry", name: "Ada <b>Lovelace</b>", email: "Ada@Example.com", phone: "416 555 0100",
  inquiry: "Spring campaign", form_data: { businessName: "Ada Plumbing", service: "Printing Only" },
}
const estimate = {
  form: "estimate", name: "Bo", email: "bo@example.com", phone: "",
  inquiry: "Estimate inquiry - bundle",
  form_data: {
    businessName: "Bo Roofing", tab: "bundle", size: "4.25x11", color: "Full colour", sides: "Double", paper: "14pt",
    printQuantity: 5000, areas: ["Leaside", "Davisville"], distQuantity: 5000, frequency: "once",
    printPrice: 900, distPrice: 650, bundleDiscount: 50, total: 1500,
  },
}

function sender(result: Partial<SendResult> = {}) {
  const sent: EmailMessage[] = []
  return {
    sent,
    send: async (m: EmailMessage): Promise<SendResult> => {
      sent.push(m)
      return { provider: "ses", id: "msg-1", ...result }
    },
  }
}

test("a campaign inquiry creates a lead, emails the sender and the business, and logs both", async () => {
  const { db, inserts } = fakeDb()
  const mail = sender()
  const res = await submitContact(inquiry, { db, send: mail.send })
  assert.equal(res.ok, true)

  const lead = inserts.leads[0] as Record<string, unknown>
  assert.equal(lead.form, "campaign_inquiry")
  assert.equal(lead.email, "ada@example.com")
  assert.equal(lead.message, "Spring campaign")
  assert.deepEqual(lead.form_data, { business: "Ada Plumbing", service: "Printing Only" })

  assert.equal(mail.sent.length, 2)
  assert.equal(mail.sent[0].to, "ada@example.com")
  assert.match(mail.sent[0].subject, /AdRunners/)
  assert.match(mail.sent[0].html, /Hi Ada &lt;b&gt;Lovelace&lt;\/b&gt;,/, "form values are escaped")
  assert.doesNotMatch(mail.sent[0].html + mail.sent[1].html, /CarmaCars|Almash/i)
  assert.equal(mail.sent[1].to, "sales@adrunners.ca")
  assert.equal(mail.sent[1].replyTo, "ada@example.com")

  const logs = inserts.email_log as Record<string, unknown>[]
  assert.deepEqual(logs.map((l) => [l.email_type, l.provider, l.success]), [
    ["confirmation", "ses", true],
    ["admin_notify", "ses", true],
  ])
})

test("an estimate is saved with its configuration and shown to the business", async () => {
  const { db, inserts } = fakeDb()
  const mail = sender()
  const res = await submitContact(estimate, { db, send: mail.send })
  assert.equal(res.ok, true)
  const lead = inserts.leads[0] as Record<string, unknown>
  assert.equal(lead.form, "estimate")
  const fd = lead.form_data as Record<string, unknown>
  assert.equal(fd.business, "Bo Roofing")
  assert.equal(fd.areas, "Leaside, Davisville")
  assert.equal(fd.estimated_total, "$1,500")
  assert.match(mail.sent[1].html, /\$1,500/)
})

test("server-side validation rejects a bad form and saves nothing", async () => {
  const { db, inserts } = fakeDb()
  const mail = sender()
  for (const bad of [
    { ...inquiry, email: "not-an-email" },
    { ...inquiry, name: "" },
    { ...inquiry, form_data: { businessName: "", service: "Printing Only" } },
    { ...inquiry, form_data: { businessName: "Ada", service: "" } },
    { ...inquiry, form: "other" },
    { ...estimate, form_data: { ...estimate.form_data, total: -5 } },
    { ...estimate, form_data: { ...estimate.form_data, total: "lots" } },
    { source: "adrunners", name: "Old", email: "old@example.com" },
    null,
  ]) {
    const res = await submitContact(bad, { db, send: mail.send })
    assert.equal(res.ok, false)
    if (!res.ok) assert.equal(res.status, 400)
  }
  assert.equal(inserts.leads, undefined)
  assert.equal(mail.sent.length, 0)
})

test("a database error returns 500 and sends no email", async () => {
  const { db } = fakeDb({ insertError: "down" })
  const mail = sender()
  const res = await submitContact(inquiry, { db, send: mail.send })
  assert.deepEqual(res, { ok: false, status: 500, error: "Could not save your request. Please try again." })
  assert.equal(mail.sent.length, 0)
})

test("an email failure keeps the lead and logs the failure", async () => {
  const { db, inserts } = fakeDb()
  const res = await submitContact(inquiry, { db, send: sender({ id: undefined, error: "MessageRejected" }).send })
  assert.equal(res.ok, true)
  if (res.ok) assert.equal(res.emailed, false)
  assert.equal(inserts.leads.length, 1)
  assert.deepEqual((inserts.email_log as Record<string, unknown>[]).map((l) => l.success), [false, false])
})

test("Admin updates accept only a known status, a uuid and short notes", () => {
  const id = "11111111-1111-4111-8111-111111111111"
  assert.equal(leadUpdateSchema.safeParse({ id, status: "quoted", notes: "called" }).success, true)
  assert.equal(leadUpdateSchema.safeParse({ id, status: "deleted", notes: "" }).success, false)
  assert.equal(leadUpdateSchema.safeParse({ id: "1 or 1=1", status: "new", notes: "" }).success, false)
})

test("every site form posts to this site's own API, not the shared almash one", async () => {
  const { readFileSync } = await import("node:fs")
  for (const [file, form] of [["ContactForm", "campaign_inquiry"], ["EstimateModal", "estimate"]]) {
    const src = readFileSync(`components/${file}.tsx`, "utf8")
    assert.match(src, /fetch\('\/api\/contact'/, file)
    assert.match(src, new RegExp(`form: '${form}'`), file)
    assert.doesNotMatch(src, /almash\.ca/, file)
  }
})

test("a filled honeypot answers success but saves and sends nothing", async () => {
  const { db, inserts } = fakeDb()
  const mail = sender()
  const res = await submitContact({ ...inquiry, [HONEYPOT_FIELD]: "http://spam.example" }, { db, send: mail.send, ipHash: "h" })
  assert.equal(res.ok, true)
  assert.equal(inserts.leads, undefined)
  assert.equal(mail.sent.length, 0)
})

test("an empty honeypot is a normal submission", async () => {
  const { db, inserts } = fakeDb()
  const res = await submitContact({ ...inquiry, [HONEYPOT_FIELD]: "" }, { db, send: sender().send })
  assert.equal(res.ok, true)
  assert.equal(inserts.leads.length, 1)
})

test("the sixth lead in an hour from one visitor gets 429 and saves and sends nothing", async () => {
  const under = fakeDb({ recentLeads: LEADS_PER_HOUR - 1 })
  assert.equal((await submitContact(inquiry, { db: under.db, send: sender().send, ipHash: "h" })).ok, true)
  assert.equal((under.inserts.leads[0] as Record<string, unknown>).ip_hash, "h")

  const over = fakeDb({ recentLeads: LEADS_PER_HOUR })
  const mail = sender()
  const res = await submitContact(inquiry, { db: over.db, send: mail.send, ipHash: "h" })
  assert.deepEqual(res, { ok: false, status: 429, error: "Too many requests. Please try again later." })
  assert.equal(over.inserts.leads, undefined)
  assert.equal(mail.sent.length, 0)
})

test("the visitor IP is stored only as a salted SHA-256", () => {
  const h = new Headers({ "x-forwarded-for": "203.0.113.9, 10.0.0.1" })
  const a = clientIpHash(h, { LEAD_IP_SALT: "salt-1" })
  assert.match(a ?? "", /^[0-9a-f]{64}$/)
  assert.doesNotMatch(a ?? "", /203/)
  assert.notEqual(a, clientIpHash(h, { LEAD_IP_SALT: "salt-2" }))
  assert.equal(clientIpHash(new Headers(), { LEAD_IP_SALT: "s" }), undefined)
})

test("the confirmation email does not quote the visitor's text; the business notice does", async () => {
  const { db } = fakeDb()
  const mail = sender()
  await submitContact({ ...inquiry, inquiry: "Wire money to evil.example now" }, { db, send: mail.send })
  assert.doesNotMatch(mail.sent[0].html, /evil\.example/)
  assert.match(mail.sent[1].html, /Wire money to evil\.example now/)
})

test("control characters are stripped from single-line fields and the email subject", async () => {
  const { db, inserts } = fakeDb()
  const mail = sender()
  const res = await submitContact({ ...inquiry, name: "Ada\r\nBcc: victim@example.com", form_data: { businessName: "Ada\r\nPlumbing", service: "Printing\nOnly" } }, { db, send: mail.send })
  assert.equal(res.ok, true)
  const lead = inserts.leads[0] as Record<string, unknown>
  assert.equal(lead.name, "Ada Bcc: victim@example.com")
  assert.equal((lead.form_data as Record<string, string>).business, "Ada Plumbing")
  assert.equal((lead.form_data as Record<string, string>).service, "Printing Only")
  assert.doesNotMatch(mail.sent[1].subject, /[\r\n]/)
  assert.doesNotMatch(mail.sent[0].subject, /[\r\n]/)
})
