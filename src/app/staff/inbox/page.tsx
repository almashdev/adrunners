import { Inbox } from '@almash/kit/inbox/Inbox'
import '@almash/kit/inbox/inbox.css'
import { Title } from '@/features/staff/ui'
import { requireStaff } from '@/server/staff'

export const metadata = { title: 'Inbox', robots: { index: false, follow: false } }

// One inbox (0179, kit inbox): chat, email, texts, calls and contact forms, one conversation a person. Who waits comes first.
export default async function InboxPage() {
  await requireStaff('/staff/inbox')
  return (<><Title>Inbox</Title><Inbox subject="Your message to AdRunners" /></>)
}
