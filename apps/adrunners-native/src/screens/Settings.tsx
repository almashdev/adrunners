import { useEffect, useState } from 'react';
import { ScrollView, Switch, Text, View } from 'react-native';
import { go } from '../nav';
import { api, biometricOn, setBiometric, setToken, signOut } from '../session';
import { turnOffAlerts, turnOnAlerts } from '../push';
import { Button, Card, H1, Note, P, Screen, success, useTheme } from '../ui';
import { space } from '../theme';
import { Choices } from './Choices';
import { Details } from './Details';

// Settings: phone alerts, the email, alert and text choices, details to fix and rewards, unlock, the staff portal for team
// members, delete my account (a native screen, as the stores require it to be reachable from the app), sign out.
export function Settings({ signedOut }: { signedOut: () => void }) {
  const { c } = useTheme();
  const [bio, setBio] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'bad'; text: string } | null>(null);
  const [sub, setSub] = useState<'main' | 'choices' | 'details'>('main');
  useEffect(() => { biometricOn().then(setBio); }, []);
  if (sub === 'choices') return <Choices back={() => setSub('main')} />;
  if (sub === 'details') return <Details back={() => setSub('main')} />;
  return (
    <ScrollView>
      <Screen scroll={false}>
        <H1>Settings</H1>
        <Card>
          <P>Phone alerts</P>
          <Button title="Turn alerts on" onPress={async () => { const r = await turnOnAlerts(); setMsg({ kind: r.ok ? 'ok' : 'bad', text: r.message }); if (r.ok) success(); }} />
          <Button kind="quiet" title="Stop alerts on this phone" onPress={async () => { await turnOffAlerts(); setMsg({ kind: 'ok', text: 'Alerts are off for this phone.' }); }} />
        </Card>
        <Card>
          <Button kind="quiet" title="What we send you: email, alerts, texts" onPress={() => setSub('choices')} />
          <Button kind="quiet" title="Details to fix and rewards" onPress={() => setSub('details')} />
        </Card>
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.m }}>
            <Text style={{ flex: 1, fontSize: 16, color: c.text }}>Unlock with Face ID or fingerprint</Text>
            <Switch value={bio} onValueChange={async (v) => { if (await setBiometric(v)) setBio(v); }} accessibilityLabel="Unlock with Face ID or fingerprint" />
          </View>
        </Card>
        {msg ? <Note kind={msg.kind}>{msg.text}</Note> : null}
        <Card>
          <Button kind="quiet" title="Help and the advertiser guide" onPress={() => go('/guide')} />
          <Button kind="quiet" title="Privacy" onPress={() => go('/privacy')} />
          <Button kind="quiet" title="Terms" onPress={() => go('/terms')} />
          <Button kind="quiet" title="Team members: open the staff portal" onPress={() => go('/staff')} />
          <Button kind="quiet" title="Delete my account" onPress={() => go('/account')} />
          <Button kind="quiet" title="Sign out" onPress={async () => { await signOut(); signedOut(); }} />
          <Button kind="quiet" title="Sign out everywhere" onPress={async () => { const r = await api.signOutEverywhere(); if (!r.ok) return setMsg({ kind: 'bad', text: r.error }); await setToken(null); signedOut(); }} />
        </Card>
      </Screen>
    </ScrollView>
  );
}
