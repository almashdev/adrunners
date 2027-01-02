import { phoneHidden } from './words';
import { ActButton } from './ops/parts';

/** "Show the number", for a person who reads only its last digits (0214). Who asked is written down. Nothing when the number is there. */
export const PhoneShow = ({ phone, kind, id }: { phone: string | null | undefined; kind: 'booking' | 'advertiser' | 'lead' | 'waitlist' | 'thread'; id: string }) =>
  phoneHidden(phone) ? <ActButton label="Show the number" name="phone_show" p={{ kind, id }} /> : null;
