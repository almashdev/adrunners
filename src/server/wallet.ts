import 'server-only';
import { buildPass, walletReady as ready } from '@almash/kit/wallet';
import { env } from '@/lib/env';

// An Apple Wallet pass for a booked slot. Signing needs AdRunners' own Pass Type ID certificate from the Apple Developer
// account; until the five WALLET_* values are set, walletReady() is false and the button is hidden.
export const walletReady = (): boolean => ready(env.wallet);

export interface PassSlot { number: string; area: string | null; run_date: string | null; slot_type: string }
export async function slotPass(p: PassSlot, statusLabel: string, requestUrl: string): Promise<Uint8Array> {
  return buildPass(env.wallet, {
    serial: p.number, organization: 'AdRunners', description: `AdRunners slot ${p.number}`,
    primary: { label: 'AREA', value: p.area ?? 'Area to be confirmed' },
    secondary: [{ key: 'status', label: 'STATUS', value: statusLabel }, ...(p.run_date ? [{ key: 'run', label: 'RUN DATE', value: `${p.run_date}T12:00:00.000Z`, date: true }] : [])],
    auxiliary: [{ key: 'number', label: 'SLOT', value: p.number }, { key: 'type', label: 'TYPE', value: p.slot_type }],
    back: [{ key: 'manage', label: 'Your request', value: requestUrl }],
    colors: { foreground: 'rgb(255, 255, 255)', background: 'rgb(13, 13, 13)', label: 'rgb(43, 146, 217)' }
  });
}
