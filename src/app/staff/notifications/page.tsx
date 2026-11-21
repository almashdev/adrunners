import { NotifyChoices, type NotifyView } from '@/features/choices/NotifyChoices'
import { Title } from '@/features/staff/ui'
import { door, requireStaff } from '@/server/staff'

export default async function StaffNotifications() {
  const staff = await requireStaff('/staff/notifications')
  const view = await door<NotifyView>(staff, 'staff_read', 'notify')
  return (<><Title sub="Your own choices. Access, site health and money emails stay on. The daily digests and the content plan are yours to switch off.">Email choices</Title><NotifyChoices view={view} as="staff" /></>)
}
