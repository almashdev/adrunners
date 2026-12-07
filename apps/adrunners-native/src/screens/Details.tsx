import { useCallback, useEffect, useState } from 'react';
import { Linking, ScrollView, Text } from 'react-native';
import { longDate, money, type Check, type Rewards } from '../api';
import { api } from '../session';
import { Button, Card, Field, H1, Note, P, Screen, Skeleton, success, useTheme } from '../ui';

/** Details to fix (a blocking one stays until fixed, a warning can wait 30 days) and the rewards: the birthday credit, used with one button. */
export function Details({ back }: { back: () => void }) {
  const { c } = useTheme();
  const [checks, setChecks] = useState<Check[] | null>(null);
  const [rewards, setRewards] = useState<Rewards | null>(null);
  const [vals, setVals] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ kind: 'ok' | 'bad'; text: string } | null>(null);
  const load = useCallback(async () => {
    const [a, b] = await Promise.all([api.checks(), api.rewards()]);
    if (a.ok) { setChecks(a.data.rows); setVals(Object.fromEntries(a.data.rows.map((r) => [r.code, r.value ?? '']))); }
    if (b.ok) setRewards(b.data);
  }, []);
  useEffect(() => { Promise.resolve().then(load); }, [load]);
  async function fix(code: string, what: 'fix' | 'later') {
    const r = await api.fixCheck(code, vals[code] ?? '', what);
    setMsg(r.ok ? { kind: 'ok', text: what === 'later' ? 'We will remind you in 30 days.' : 'Saved. Thank you.' } : { kind: 'bad', text: r.error });
    if (r.ok) { success(); load(); }
  }
  return (
    <ScrollView>
      <Screen scroll={false}>
        <H1>Details and rewards</H1>
        {checks === null ? <Skeleton rows={3} /> : checks.length === 0 ? <Card><P>Nothing to fix. We have the details we need.</P></Card> : checks.map((k) => (
          <Card key={k.code}>
            <Text style={{ fontSize: 16, fontWeight: '600', color: c.text }}>{k.title}{k.level === 'blocking' ? ' (needed)' : ''}</Text>
            <P quiet>{k.text}</P>
            {k.field ? <Field label={k.label ?? 'Value'} value={vals[k.code] ?? ''} onChangeText={(v) => setVals((s) => ({ ...s, [k.code]: v }))} autoCapitalize={k.field === 'postal_code' ? 'characters' : 'words'} keyboardType={k.field === 'phone' ? 'phone-pad' : 'default'} /> : null}
            {k.field ? <Button title="Save" onPress={() => fix(k.code, 'fix')} /> : null}
            {k.level === 'warning' ? <Button kind="quiet" title="Remind me in 30 days" onPress={() => fix(k.code, 'later')} /> : null}
          </Card>))}
        {msg ? <Note kind={msg.kind}>{msg.text}</Note> : null}
        {rewards?.on ? (
          <Card>
            <Text style={{ fontSize: 16, fontWeight: '600', color: c.text }}>Rewards</Text>
            {rewards.credits.filter((x) => !x.used && (!x.ends_at || new Date(x.ends_at) > new Date())).map((x) => (
              <Card key={x.code}><P>{money(x.cents)} {x.label.toLowerCase()}. Code {x.code}{x.ends_at ? `, use it by ${longDate(x.ends_at)}` : ''}.</P>
                <Button title="Use my credit" onPress={() => Linking.openURL(`https://adrunners.ca/request?promo=${encodeURIComponent(x.code)}`)} /></Card>))}
            <P quiet>{rewards.birthday ? `Your birthday is on file. We send you a ${money(rewards.birthday_cents)} credit each year.` : `Add your birthday (month and day) on the site under Rewards and we send you a ${money(rewards.birthday_cents)} credit each year.`}</P>
          </Card>) : null}
        <Button kind="quiet" title="Back" onPress={back} />
      </Screen>
    </ScrollView>
  );
}
