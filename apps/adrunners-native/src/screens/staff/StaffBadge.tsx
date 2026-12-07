import { Badge } from '../../ui';
import { statusTone, statusWord } from './words';

/** A status in the site's words and tone (src/features/staff/ui.tsx Badge). The kit has no grey badge, so grey shows as accent. */
export function StaffBadge({ status }: { status: string }) {
  const t = statusTone(status);
  return <Badge kind={t === 'quiet' ? 'accent' : t}>{statusWord(status)}</Badge>;
}
