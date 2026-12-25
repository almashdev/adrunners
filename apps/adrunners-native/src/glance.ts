import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { addPushToStartTokenListener } from 'expo-widgets';
import { report } from '@almash/kit/native-app/problem';
import { createGlance, type GlanceAnswer, type GlanceCard, type GlancePhone, type HomeWidget, type LiveFactory } from '@almash/kit/native-app/glance';
import type { Answer } from './api';
import { fcmToken } from './push';
import { api, getToken, platform } from './session';
import type { GlanceSeen } from './screens/partner/api';
import { getSecret, heldKinds, partnerApi } from './screens/partner/session';
import { getStaffToken, staffClient } from './screens/staff/session';
import home from './widgets/glance';
import live from './widgets/live';
import { look } from './widgets/look';

// The Home and Lock Screen widget, and the card on the Lock Screen and in the Dynamic Island (REQ-120). The words come from
// the site (src/features/mobile/glance-view.ts). A phone that holds more than one sign-in shows the day of the first here:
// distributor, staff, advertiser. A keychain that is still locked throws, which leaves everything as it is.
type Way = { read: (b: Record<string, unknown>) => Promise<Answer<GlanceSeen>>; card: ((b: Record<string, unknown>) => Promise<Answer<unknown>>) | null };
async function ways(): Promise<Way[]> {
  const out: Way[] = [], key = await getSecret('distributor');
  if (key) out.push({ read: (b) => partnerApi.glance(key, b), card: (b) => partnerApi.glanceCard(key, b) });
  if (await getStaffToken()) out.push({ read: (b) => staffClient.post('/staff/glance', b), card: null });
  if (await getToken()) out.push({ read: (b) => api.post('/glance', b), card: (b) => api.post('/glance/card', b) });
  return out;
}
/** The phone's Firebase address goes as `phone`: `token` is a distributor's private link on the site's side. */
const body = <T extends GlancePhone | GlanceCard>({ token, ...rest }: T) => ({ ...rest, phone: token });
const forget = async (token: string | null) => { if (token) await api.post('/glance/forget', { phone: token }); };

export const glance = createGlance({
  platform, app: Constants.expoConfig?.version ?? '0.0.0', look, home: home as HomeWidget | null, live: live as LiveFactory | null,
  onStartToken: addPushToStartTokenListener,
  phone: async () => (Device.isDevice ? fcmToken() : null),
  async read(p): Promise<GlanceAnswer> {
    const all = await ways();
    if (!all.length) {
      await forget(p.token);
      // an investor, a referral partner or a printer is signed in and has no widget of their own
      return (await heldKinds()).length ? { view: { at: '', board: null, live: [] }, showing: null, seen: [] } : 'out';
    }
    // a private link that ran out does not hide the day of the next sign-in
    for (const w of all) {
      const r = await w.read(body(p));
      if (r.ok) return r.data;
      if (r.code !== 'auth') return null;
    }
    await forget(p.token);
    return 'out';
  },
  async card(c) {
    for (const w of await ways()) {
      if (!w.card) return;
      const r = await w.card(body(c));
      if (r.ok) return;
      if (r.code !== 'auth') throw new Error(`glance card: ${r.code}`);
    }
  },
  report: (e, part) => report(e, `glance ${part}`)
});
