import { render } from '@almash/kit/guides'
import { STAFF_GUIDE } from '@/guides/staff'
import { requireStaff } from '@/server/staff'

// The staff guide, written in docs/guides/staff.md and rendered to safe HTML by the kit's guide renderer.
export default async function Guide() {
  await requireStaff('/staff/guide')
  const { html } = render(STAFF_GUIDE.replace(/^# .*\n/, ''))
  return (
    <article className="prose max-w-3xl rounded-xl border border-border bg-white p-6">
      <h1>AdRunners staff guide</h1>
      <div dangerouslySetInnerHTML={{ __html: html }} />
    </article>
  )
}
