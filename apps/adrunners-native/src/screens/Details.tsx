import { useCallback, useEffect, useState } from 'react';
import { BackHandler, View } from 'react-native';
import { go } from '../nav';
import { longDate, money, type Check, type Rewards } from '../api';
import { PostalField } from '../AddressFields';
import { api } from '../session';
import { useBack } from '../Offline';
import { InSight, Badge, Button, Card, Columns, Empty, Failed, Field, H3, Header, Note, P, Screen, Skeleton, success } from '../ui';

/** Details to fix (a blocking one stays until fixed, a warning can wait 30 days) and the rewards: the birthday credit, used with one button. */
export function Details({ back }: { back: () => void }) {
  const [checks, setChecks] = useState<Check[] | null>(null);
  const [rewards, setRewards] = useState<Rewards | null>(null);
  const [vals, setVals] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'bad'; text: string } | null>(null);
  const load = useCallback(async () => {
    const [a, b] = await Promise.all([api.checks(), api.rewards()]);
    if (a.ok) { setChecks(a.data.rows); setErr(null); setVals(Object.fromEntries(a.data.rows.map((r) => [r.code, r.value ?? '']))); } else setErr(a.error);
    if (b.ok) setRewards(b.data);
  }, []);
  useEffect(() => { Promise.resolve().then(load); }, [load]);
  useBack(load);
  // the phone's own back button returns to the page this opened from
  useEffect(() => { const s = BackHandler.addEventListener('hardwareBackPress', () => { back(); return true; }); return () => s.remove(); }, [back]);
  async function fix(code: string, what: 'fix' | 'later') {
    const r = await api.fixCheck(code, vals[code] ?? '', what);
    setMsg(r.ok ? { kind: 'ok', text: what === 'later' ? 'We will remind you in 30 days.' : 'Saved. Thank you.' } : { kind: 'bad', text: r.error });
    if (r.ok) { success(); load(); }
  }
  return (
    <Screen onRefresh={load}>
      <View style={{ alignItems: 'flex-start' }}><Button kind="ghost" small icon="chevron-left" title="Back" onPress={back} /></View>
      <Header title="Details and rewards" lead="What we still need from you, and what you have earned." />
      {msg ? <InSight key={msg.text}><Note kind={msg.kind}>{msg.text}</Note></InSight> : null}
      {checks === null ? (err ? <Failed text={err} onRetry={load} /> : <Skeleton cards={2} />) : (
        <Columns>
          {checks.length === 0 ? <Card><Empty icon="circle-check" title="Nothing to fix" body="We have the details we need." /></Card> : checks.map((k) => (
            <Card key={k.code}>
              {k.level === 'blocking' ? <Badge kind="warn">Needed</Badge> : null}
              <H3>{k.title}</H3>
              <P quiet>{k.text}</P>
              {k.field === 'postal_code' ? <PostalField label={k.label ?? 'Value'} value={vals[k.code] ?? ''} onChange={(v) => setVals((s) => ({ ...s, [k.code]: v }))} />
                : k.field ? <Field label={k.label ?? 'Value'} value={vals[k.code] ?? ''} onChangeText={(v) => setVals((s) => ({ ...s, [k.code]: v }))} autoCapitalize="words" keyboardType={k.field === 'phone' ? 'phone-pad' : 'default'} /> : null}
              {k.field ? <Button title="Save" onPress={() => fix(k.code, 'fix')} /> : null}
              {k.level === 'warning' ? <Button kind="quiet" title="Remind me in 30 days" onPress={() => fix(k.code, 'later')} /> : null}
            </Card>))}
          {rewards?.on ? (
            <Card>
              <H3>Rewards</H3>
              {rewards.credits.filter((x) => !x.used && (!x.ends_at || new Date(x.ends_at) > new Date())).map((x) => (
                <Card key={x.code}><P>{money(x.cents)} {x.label.toLowerCase()}. Code {x.code}{x.ends_at ? `, use it by ${longDate(x.ends_at)}` : ''}.</P>
                  <Button title="Use my credit" onPress={() => go(`/request?promo=${encodeURIComponent(x.code)}`)} /></Card>))}
              <P quiet>{rewards.birthday ? `Your birthday is on file. We send you a ${money(rewards.birthday_cents)} credit each year.` : `Add your birthday (month and day) in your account under Rewards and we send you a ${money(rewards.birthday_cents)} credit each year.`}</P>
              {rewards.birthday ? null : <Button kind="quiet" title="Add my birthday" onPress={() => { back(); go('/account'); }} />}
            </Card>) : null}
        </Columns>)}
    </Screen>
  );
}
