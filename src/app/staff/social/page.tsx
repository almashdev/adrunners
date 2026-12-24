import '@almash/kit/social/social.css'
import { NotForRole } from '@/features/staff/NotForRole'
import { SocialPlanView, SOCIAL_INTRO, channelName, dayName, type SocialFormProps, type SocialPlan, type SocialPost } from '@almash/kit/social'
import { Act } from '@/features/staff/Act'
import { sinput } from '@/features/staff/styles'
import { Live } from '@/features/staff/Live'
import { Title } from '@/features/staff/ui'
import { ORIGIN } from '@/lib/seo'
import { door, requireStaff } from '@/server/staff'

type Plan = Omit<SocialPlan, 'rows'> & { rows: Array<SocialPost & { note: string | null }> }

// The monthly content plan per channel (almash REQ-008), built once in the kit (REQ-078, kit social). Nothing is marked
// posted until a person has approved it; the database refuses it. A rejection says why, so the next plan is better.
function Form({ label, hidden, quiet, children }: SocialFormProps) {
  return (
    <Act action="social_act" hidden={{ what: hidden.do, id: hidden.id }} label={label} quiet={quiet} className="space-y-2">
      {children}
      {hidden.do === 'reject' ? <input name="note" placeholder="Why" aria-label="Why" required minLength={3} maxLength={300} className={sinput} /> : null}
    </Act>
  )
}

export default async function Social({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const staff = await requireStaff('/staff/social')
  if (staff.role !== 'admin' && staff.role !== 'sales') return <NotForRole title="Content calendar" who="Sales" />
  const q = await searchParams
  const v = await door<Plan>(staff, 'staff_read', 'social', q.month && /^\d{4}-\d{2}-01$/.test(q.month) ? { month: q.month } : {})
  const next = new Date(); next.setUTCMonth(next.getUTCMonth() + 1); next.setUTCDate(1)
  return (
    <>
      <Live topics={['alerts']} />
      <Title sub={SOCIAL_INTRO}>Content calendar</Title>
      <div className="mb-4">
        <Act action="social_act" hidden={{ what: 'plan', month: `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, '0')}-01` }} label="Write next month's plan" quiet />
      </div>
      <SocialPlanView plan={v} origin={ORIGIN} monthHref={(m) => `/staff/social?month=${m}`} Form={Form} />
      {v.rows.some((r) => r.note) ? (
        <section className="mt-6 text-sm text-black" aria-labelledby="social-why"><h2 id="social-why" className="mb-2 font-semibold">Why posts were rejected</h2>
          <ul className="grid gap-1">{v.rows.filter((r) => r.note).map((r) => <li key={r.id}>{dayName(r.day)}, {channelName(r.channel)}: {r.note}{r.by ? ` (${r.by})` : ''}</li>)}</ul></section>) : null}
    </>
  )
}
