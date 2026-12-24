import { useEffect, useState } from 'react';
import { Button, Header, IconDot, Note, P, Screen } from '../../ui';
import { BRAND } from '../../brand';
import { onStaffSignIn, startStaffSignIn } from './session';

/** Staff sign-in: the Almash hub in the phone's own browser, with the second step, then back to the app. */
export function StaffSignIn() {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => onStaffSignIn((r) => { setBusy(false); setErr(r.ok ? null : r.message); }), []);
  async function start() {
    setErr(null); setBusy(true);
    try { await startStaffSignIn(); } catch { setErr('The browser did not open. Try again.'); }
    setBusy(false);
  }
  return (
    <Screen narrow>
      <IconDot name="shield-check" size={52} />
      <Header title={`${BRAND.name} staff`} />
      <P>Staff sign in at the Almash hub with two steps: your password, then your second step.</P>
      <P quiet>Your browser opens for the sign-in and brings you back here. Staff access lasts 12 hours on this phone.</P>
      {err ? <Note kind="bad">{err}</Note> : null}
      <Button icon="log-in" title="Sign in with Almash" busy={busy} onPress={start} />
    </Screen>
  );
}
