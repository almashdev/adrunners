import { useState } from 'react';
import { Switch, Text, View } from 'react-native';
import { Button, Field, Note, success, useTheme } from '../../ui';
import { space, type } from '../../theme';
import { go } from '../../nav';
import { api } from '../../session';
import { missingLead } from './lead';
import { APPLE_RELAY_NOTE, isAppleRelay } from '@almash/kit/forms/apple-relay';

/** The short form on a distribution page for a place without a run (the website's PlaceLeadForm): a lead tagged with the place and the service. */
export function PlaceLeadForm({ props }: { props?: Record<string, string | number | boolean | null> }) {
  const { c } = useTheme();
  const service = String(props?.service ?? ''), place = String(props?.place ?? ''), placeName = String(props?.placeName ?? 'this place');
  const [name, setName] = useState(''), [email, setEmail] = useState(''), [business, setBusiness] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<{ ok: boolean; text: string } | null>(null);
  async function send() {
    const miss = missingLead(name, email);
    if (miss) { setState({ ok: false, text: miss }); return; }
    setBusy(true); setState(null);
    const r = await api.post<{ message: string }>('/seo/place-lead', { service, place, name: name.trim(), email: email.trim(), business: business.trim(), consent });
    setBusy(false);
    if (r.ok) { success(); setState({ ok: true, text: r.data.message }); } else setState({ ok: false, text: r.error });
  }
  if (state?.ok) return <Note kind="ok">{state.text}</Note>;
  return (
    <View style={{ gap: space.m }}>
      <Field label="Your name" value={name} onChangeText={setName} autoComplete="name" textContentType="name" maxLength={120} enterKeyHint="next" />
      <Field label="Email address" value={email} onChangeText={setEmail} keyboardType="email-address" inputMode="email" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" maxLength={254} enterKeyHint="next" />
      {isAppleRelay(email) ? <Note kind="warn">{APPLE_RELAY_NOTE}</Note> : null}
      <Field label="Business name (optional)" value={business} onChangeText={setBusiness} autoComplete="organization" textContentType="organizationName" maxLength={160} enterKeyHint="send" />
      <View style={{ flexDirection: 'row', gap: space.m, alignItems: 'flex-start' }}>
        <Switch value={consent} onValueChange={setConsent} accessibilityLabel="Send me AdRunners tips and offers by email" />
        <Text style={{ flex: 1, color: c.text2, fontSize: type.small + 1, lineHeight: 20 }}>
          Send me AdRunners tips and offers by email. You can unsubscribe with one click. See our <Text style={{ color: c.ink, textDecorationLine: 'underline' }} onPress={() => go('/privacy')}>privacy policy</Text>.
        </Text>
      </View>
      {state ? <Note kind="bad">{state.text}</Note> : null}
      <Button title={`Ask for a run in ${placeName}`} onPress={send} busy={busy} />
    </View>
  );
}
