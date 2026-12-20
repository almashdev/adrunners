import '@almash/kit/social/social.css'
import { SocialPlanView, SOCIAL_INTRO, type SocialFormProps, type SocialPlan } from '@almash/kit/social'
import { Act, sinput } from '@/features/staff/Act'
import { Live } from '@/features/staff/Live'
import { Title } from '@/features/staff/ui'
import { ORIGIN } from '@/lib/seo'
import { door, requireStaff } from '@/server/staff'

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
  const q = await searchParams
  const v = await door<SocialPlan>(staff, 'staff_read', 'social', q.month && /^\d{4}-\d{2}-01$/.test(q.month) ? { month: q.month } : {})
  const next = new Date(); next.setUTCMonth(next.getUTCMonth() + 1); next.setUTCDate(1)
  return (
    <>
      <Live topics={['alerts']} />
      <Title sub={SOCIAL_INTRO}>Content calendar</Title>
      <div className="mb-4">
        <Act action="social_act" hidden={{ what: 'plan', month: `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, '0')}-01` }} label="Write next month's plan" quiet />
      </div>
      <SocialPlanView plan={v} origin={ORIGIN} monthHref={(m) => `/staff/social?month=${m}`} Form={Form} />
    </>
  )
}
