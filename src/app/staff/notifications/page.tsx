import { BrowserAlerts } from '@/features/alerts/BrowserAlerts'
import { NotifyChoices, type NotifyView } from '@/features/choices/NotifyChoices'
import { Title } from '@/features/staff/ui'
import { webPushKeys } from '@/integrations/push'
import { door, requireStaff } from '@/server/staff'

export default async function StaffNotifications() {
  const staff = await requireStaff('/staff/notifications')
  const view = await door<NotifyView>(staff, 'staff_read', 'notify')
  const publicKey = webPushKeys()?.publicKey
  return (<><Title sub="Your own choices. Access, site health and money emails stay on. The daily digests and the content plan are yours to switch off.">Email choices</Title><NotifyChoices view={view} as="staff" />{publicKey && <BrowserAlerts as="staff" publicKey={publicKey} />}</>)
}
