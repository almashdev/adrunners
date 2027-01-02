import { Badge } from '../../ui';
import { statusTone, statusWord } from './words';

/** A status in the site's words and tone (src/features/staff/ui.tsx Badge). */
export function StaffBadge({ status, word }: { status: string; word?: string }) {
  const t = statusTone(status);
  return <Badge kind={t}>{word ?? statusWord(status)}</Badge>;
}
