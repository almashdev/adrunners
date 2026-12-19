import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { StackActions, useNavigation } from '@react-navigation/native';
import * as Device from 'expo-device';
import { go } from '../../nav';
import { authChanged } from '../../nav';
import { api, platform, setToken } from '../../session';
import { Button, Field, H1, Note, P, success, useTheme } from '../../ui';
import { space, type } from '../../theme';
import type { RouteProps } from '../registry';
import { acct, Loading, Missing, Page, Says, useLoad, type Said } from './controls';
import { queryOf, safeNext, signUpMissing, EMAIL } from './util';
import { setReset, takeReset } from './reset';
import { APPLE_RELAY_NOTE, isAppleRelay } from '@almash/kit/forms/apple-relay';

const device = () => Device.modelName ?? 'Phone';

/** Sign-in done: keep the token, tell the app shell, and replace this screen with where the person was going. */
function useFinish() {
  const nav = useNavigation();
  return async (token: string, next: string) => {
    await setToken(token); success(); authChanged();
    nav.dispatch(StackActions.replace('Route', { path: next }));
  };
}

const LinkText = ({ children, onPress }: { children: string; onPress: () => void }) => { const { c } = useTheme(); return <Text accessibilityRole="link" onPress={onPress} style={{ color: c.ink, fontSize: type.body, fontWeight: '600', textDecorationLine: 'underline', minHeight: 44, paddingVertical: 10 }}>{children}</Text>; };

export function SignInScreen({ path }: RouteProps) {
  const q = queryOf(path), next = safeNext(q.next);
  const finish = useFinish();
  const opts = useLoad(() => acct.authOptions(), []);
  const [mode, setMode] = useState<'password' | 'link'>('password');
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false); const [said, setSaid] = useState<Said>(null);
  const o = opts.data;
  useEffect(() => { if (o && !o.password && o.link) setMode('link'); }, [o]);
  async function signIn() {
    const missing = [...(email.trim() ? [] : ['your email address']), ...(password ? [] : ['your password'])];
    if (missing.length) return setSaid({ kind: 'bad', text: `Add ${missing.join(' and ')}.` });
    setBusy(true); setSaid(null);
    const r = await api.signIn(email.trim(), password, platform, device());
    setBusy(false);
    if (!r.ok) return setSaid({ kind: 'bad', text: r.error });
    await finish(r.data.token, next);
  }
  async function sendLink() {
    if (!EMAIL.test(email.trim())) return setSaid({ kind: 'bad', text: 'Add a valid email address.' });
    setBusy(true); setSaid(null);
    const r = await acct.emailLink(email.trim());
    setBusy(false);
    setSaid(r.ok ? { kind: 'ok', text: r.data.message } : { kind: 'bad', text: r.error });
  }
  return (
    <Page>
      <H1>Sign in</H1>
      <P quiet>See your slot requests, your run dates and your artwork in one place.</P>
      {q.out ? <Note kind="ok">You are signed out.</Note> : null}
      {q.why === 'link' ? <Note kind="bad">That link has expired or was already used. Ask for a new one below.</Note> : null}
      {opts.busy && !o ? <Loading /> : o && !o.open ? <Note kind="warn">Accounts open soon. Until then, follow your request with the link in your confirmation email.</Note> : (
        <View style={{ gap: space.m }}>
          {o?.password && o.link ? (
            <View style={{ flexDirection: 'row', gap: space.s }}>
              <View style={{ flex: 1 }}><Button kind={mode === 'password' ? 'primary' : 'quiet'} title="Password" onPress={() => setMode('password')} /></View>
              <View style={{ flex: 1 }}><Button kind={mode === 'link' ? 'primary' : 'quiet'} title="Email me a link" onPress={() => setMode('link')} /></View>
            </View>) : null}
          <Field label="Email address" value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" textContentType="emailAddress" autoCapitalize="none" autoCorrect={false} inputMode="email" maxLength={254} enterKeyHint={mode === 'password' ? 'next' : 'go'} />
          {mode === 'password' ? <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" textContentType="password" maxLength={200} enterKeyHint="go" onSubmitEditing={signIn} /> : null}
          <Says said={said} />
          <Button title={mode === 'password' ? 'Sign in' : 'Email me a sign-in link'} onPress={mode === 'password' ? signIn : sendLink} busy={busy} />
          {mode === 'password' ? <LinkText onPress={() => go('/reset-password')}>Forgot your password</LinkText> : null}
        </View>)}
      <P quiet>New here?</P>
      <LinkText onPress={() => go('/sign-up')}>Create an account</LinkText>
      <LinkText onPress={() => go('/request')}>Send a slot request first</LinkText>
    </Page>
  );
}

export function SignUpScreen(_: RouteProps) {
  const [f, setF] = useState({ name: '', email: '', password: '' });
  const [tried, setTried] = useState(false); const [busy, setBusy] = useState(false); const [said, setSaid] = useState<Said>(null);
  const opts = useLoad(() => acct.authOptions(), []);
  const missing = signUpMissing(f);
  async function send() {
    setTried(true);
    if (missing.length) return;
    setBusy(true); setSaid(null);
    const r = await acct.signUp(f.name.trim(), f.email.trim(), f.password);
    setBusy(false);
    setSaid(r.ok ? { kind: 'ok', text: r.data.message } : { kind: 'bad', text: r.error });
    if (r.ok) success();
  }
  const set = (k: keyof typeof f) => (v: string) => setF((p) => ({ ...p, [k]: v }));
  const done = said?.kind === 'ok';
  return (
    <Page>
      <H1>Create your account</H1>
      <P quiet>Use the email address you sent your slot request with and your requests appear in your account.</P>
      {opts.data && !(opts.data.open && opts.data.password) ? <Note kind="warn">Accounts open soon. Until then, follow your request with the link in your confirmation email.</Note> : done ? <Says said={said} /> : (
        <View style={{ gap: space.m }}>
          <Field label="Your name" value={f.name} onChangeText={set('name')} autoComplete="name" textContentType="name" maxLength={120} />
          <Field label="Email address" value={f.email} onChangeText={set('email')} keyboardType="email-address" autoComplete="email" textContentType="emailAddress" autoCapitalize="none" autoCorrect={false} maxLength={254} />
          {isAppleRelay(f.email) ? <Note kind="warn">{APPLE_RELAY_NOTE}</Note> : null}
          <Field label="Password (10 characters or more)" value={f.password} onChangeText={set('password')} secureTextEntry autoComplete="new-password" textContentType="newPassword" maxLength={200} />
          <Missing items={missing} tried={tried} />
          <Says said={said} />
          <Button title="Create my account" onPress={send} busy={busy} />
        </View>)}
      <P quiet>Already have an account?</P>
      <LinkText onPress={() => go('/sign-in')}>Sign in</LinkText>
    </Page>
  );
}

export function ResetPasswordScreen(_: RouteProps) {
  const [email, setEmail] = useState(''); const [busy, setBusy] = useState(false); const [said, setSaid] = useState<Said>(null);
  async function send() {
    if (!EMAIL.test(email.trim())) return setSaid({ kind: 'bad', text: 'Add a valid email address.' });
    setBusy(true); setSaid(null);
    const r = await acct.reset(email.trim());
    setBusy(false);
    setSaid(r.ok ? { kind: 'ok', text: r.data.message } : { kind: 'bad', text: r.error });
  }
  return (
    <Page>
      <H1>Choose a new password</H1>
      <P quiet>Tell us your email address and we send a link that lets you choose a new password.</P>
      <Field label="Email address" value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" textContentType="emailAddress" autoCapitalize="none" autoCorrect={false} maxLength={254} enterKeyHint="send" onSubmitEditing={send} />
      <Says said={said} />
      <Button title="Send the link" onPress={send} busy={busy} />
      <P quiet>Remembered it?</P>
      <LinkText onPress={() => go('/sign-in')}>Sign in</LinkText>
    </Page>
  );
}

const CONFIRM_WORDS: Record<string, [string, string, string]> = {
  signup: ['One more tap', 'Press the button to confirm your email address and open your account.', 'Confirm my email'],
  recovery: ['Choose a new password', 'Press the button to continue to the new password page.', 'Continue'],
  magiclink: ['One more tap', 'Press the button to sign in.', 'Continue']
};
/** The link in an email lands here (deep link /auth/confirm). The one-time token is spent only when the person presses the button. */
export function ConfirmScreen({ path }: RouteProps) {
  const q = queryOf(path);
  const finish = useFinish();
  const nav = useNavigation();
  const ok = /^[A-Za-z0-9_-]{16,200}$/.test(q.t ?? '') && q.k in CONFIRM_WORDS;
  const [busy, setBusy] = useState(false); const [said, setSaid] = useState<Said>(null);
  if (!ok) return <Page><H1>That link did not work</H1><Note kind="bad">That link has expired or was already used. Ask for a new one.</Note><Button title="Go to sign in" onPress={() => go('/sign-in?why=link')} /></Page>;
  const [title, body, button] = CONFIRM_WORDS[q.k]!;
  async function run() {
    setBusy(true); setSaid(null);
    const r = await acct.confirm(q.t!, q.k!, platform, device());
    if (!r.ok) { setBusy(false); return setSaid({ kind: 'bad', text: r.error }); }
    if (q.k === 'recovery' && r.data.reset) setReset(r.data.reset);
    await setToken(r.data.token); success(); authChanged();
    setBusy(false);
    nav.dispatch(StackActions.replace('Route', { path: q.k === 'recovery' ? '/account/password' : safeNext(q.next) }));
  }
  return <Page><H1>{title}</H1><P quiet>{body}</P><Says said={said} /><Button title={button} onPress={run} busy={busy} /></Page>;
}

/** The new password step: works for 15 minutes after the reset link (the short-lived key is kept in memory only). */
export function PasswordScreen(_: RouteProps) {
  const nav = useNavigation();
  const [password, setPassword] = useState(''); const [busy, setBusy] = useState(false); const [said, setSaid] = useState<Said>(null);
  async function save() {
    if (password.length < 10) return setSaid({ kind: 'bad', text: 'Choose a password of at least 10 characters.' });
    const reset = takeReset();
    if (!reset) return setSaid({ kind: 'bad', text: 'That link has expired or was already used. Ask for a new one.' });
    setBusy(true); setSaid(null);
    const r = await acct.newPassword(password, reset, platform, device());
    setBusy(false);
    if (!r.ok) return setSaid({ kind: 'bad', text: r.error });
    await setToken(r.data.token); success(); authChanged();
    nav.dispatch(StackActions.replace('Route', { path: '/account?saved=password' }));
  }
  return (
    <Page>
      <H1>Choose a new password</H1>
      <P quiet>This page works for 15 minutes after you open the link from your email.</P>
      <Field label="New password (10 characters or more)" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" textContentType="newPassword" maxLength={200} enterKeyHint="done" onSubmitEditing={save} />
      <Says said={said} />
      <Button title="Save my new password" onPress={save} busy={busy} />
    </Page>
  );
}
