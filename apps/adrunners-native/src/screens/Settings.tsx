import { useEffect, useState } from 'react';
import { Linking, ScrollView, Switch, Text, View } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { api, biometricOn, setBiometric, setToken } from '../session';
import { turnOffAlerts, turnOnAlerts } from '../push';
import { Button, Card, H1, Note, P, Screen, success, useTheme } from '../ui';
import { space } from '../theme';
import { Choices } from './Choices';
import { Details } from './Details';

// Settings: phone alerts, the email, alert and text choices, details to fix and rewards, unlock, the staff portal for team
// members, delete my account (the site's own page, as the stores require it to be reachable from the app), sign out.
export function Settings({ signedOut }: { signedOut: () => void }) {
  const { c } = useTheme();
  const [bio, setBio] = useState(false);
  const [links, setLinks] = useState<{ privacy: string; terms: string; help: string; delete_account: string; site: string } | null>(null);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'bad'; text: string } | null>(null);
  const [sub, setSub] = useState<'main' | 'choices' | 'details'>('main');
  useEffect(() => { biometricOn().then(setBio); api.meta().then((r) => r.ok && setLinks(r.data)); }, []);
  const site = links?.site ?? 'https://adrunners.ca';
  if (sub === 'choices') return <Choices back={() => setSub('main')} />;
  if (sub === 'details') return <Details back={() => setSub('main')} />;
  return (
    <ScrollView>
      <Screen>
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
          <Button kind="quiet" title="Help and the advertiser guide" onPress={() => Linking.openURL(links?.help ?? `${site}/guide`)} />
          <Button kind="quiet" title="Privacy" onPress={() => Linking.openURL(links?.privacy ?? `${site}/privacy`)} />
          <Button kind="quiet" title="Terms" onPress={() => Linking.openURL(links?.terms ?? `${site}/terms`)} />
          <Button kind="quiet" title="Team members: open the staff portal" onPress={() => WebBrowser.openBrowserAsync(`${site}/sso/start?next=/staff`)} />
          <Button kind="quiet" title="Delete my account" onPress={() => Linking.openURL(links?.delete_account ?? `${site}/account#delete`)} />
          <Button kind="quiet" title="Sign out" onPress={async () => { await api.signOut(); await setToken(null); signedOut(); }} />
        </Card>
      </Screen>
    </ScrollView>
  );
}
