import { useEffect, useState } from 'react';
import { Linking } from 'react-native';
import { go } from '../nav';
import { api, biometricOn, BUILD, setBiometric, setToken, signOut as endMember } from '../session';
import { dropFiles } from '../uploads';
import { alertsOn, turnOffAlerts, turnOnAlerts } from '../push';
import { InSight, Button, Card, Columns, Group, Header, Note, Row, Screen, Small, success, SwitchRow } from '../ui';
import { Details } from './Details';

// Settings: phone alerts, the email, alert and text choices, details to fix and rewards, unlock, the staff portal for team
// members, delete my account (a native screen, as the stores require it to be reachable from the app), sign out.
export function Settings({ signedOut }: { signedOut: () => void }) {
  const [bio, setBio] = useState(false);
  const [alerts, setAlerts] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'bad'; text: string; settings?: boolean } | null>(null);
  const [details, setDetails] = useState(false);
  useEffect(() => { biometricOn().then(setBio); alertsOn().then(setAlerts).catch(() => {}); }, []);
  if (details) return <Details back={() => setDetails(false)} />;
  async function flip(v: boolean) {
    if (busy) return;
    setBusy(true); setAlerts(v); setMsg(null);
    if (v) { const r = await turnOnAlerts(); setAlerts(r.ok); setMsg({ kind: r.ok ? 'ok' : 'bad', text: r.message, settings: r.settings }); if (r.ok) success(); }
    else { await turnOffAlerts(); setMsg({ kind: 'ok', text: 'Alerts are off for this phone.' }); }
    setBusy(false);
  }
  async function signOut() { setBusy(true); await dropFiles('member'); await turnOffAlerts().catch(() => {}); await endMember(); signedOut(); }
  async function everywhere() { setBusy(true); const r = await api.signOutEverywhere(); setBusy(false); if (!r.ok) return setMsg({ kind: 'bad', text: r.error }); await dropFiles('member'); await turnOffAlerts().catch(() => {}); await setToken(null); signedOut(); }
  return (
    <Screen>
      <Header title="Settings" />
      {msg ? <InSight key={msg.text}><Note kind={msg.kind}>{msg.text}</Note></InSight> : null}
      {msg?.settings ? <Button kind="quiet" icon="settings" title="Open the phone settings" onPress={() => Linking.openSettings()} /> : null}
      <Columns>
        <Card>
          <SwitchRow icon="bell-ring" label="Alerts on this phone" detail="Quotes, proofs and run updates as they happen" value={alerts} disabled={busy} onChange={(v) => void flip(v)} />
          <SwitchRow icon="fingerprint" label="Unlock with Face ID or fingerprint" detail="Asks again after a minute away" value={bio} onChange={async (v) => { if (await setBiometric(v)) setBio(v); else setMsg({ kind: 'bad', text: 'Set up Face ID or a fingerprint in your phone settings first.' }); }} />
        </Card>
        <Group title="Your account">
          <Row icon="circle-user" title="Account" detail="Your details, artwork, receipts and documents" onPress={() => go('/account')} />
          <Row icon="sliders-horizontal" title="What we send you" detail="Email, alerts and texts by topic" onPress={() => go('/account/notifications')} />
          <Row icon="gift" title="Details to fix and rewards" onPress={() => setDetails(true)} />
          <Row icon="trash-2" title="Delete my account" onPress={() => go('/account?delete=1')} last />
        </Group>
        <Group title="Help">
          <Row icon="book-open" title="Advertiser guide" onPress={() => go('/guide')} />
          <Row icon="mail" title="Contact us" onPress={() => go('/contact')} />
          <Row icon="shield-check" title="Privacy" onPress={() => go('/privacy')} />
          <Row icon="file-text" title="Terms" onPress={() => go('/terms')} />
          <Row icon="lock" title="Team members: staff portal" onPress={() => go('/staff')} last />
        </Group>
      </Columns>
      <Button kind="quiet" icon="log-out" title="Sign out" busy={busy} onPress={signOut} />
      <Button kind="quiet" title="Sign out everywhere" disabled={busy} onPress={everywhere} />
      <Small>{`App build ${BUILD}`}</Small>
    </Screen>
  );
}
