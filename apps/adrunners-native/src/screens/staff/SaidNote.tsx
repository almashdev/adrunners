import { useEffect, useState } from 'react';
import { View } from 'react-native';
import type { Answer } from '@almash/kit/native-app/api-core';
import { Button, InSight, Note, Said } from '../../ui';
import { space } from '../../theme';
import { onStaffSignIn, stepUpStaff } from './session';
import { CONFIRMED, isStepUp } from './words';

export interface Said { ok: boolean; m: string; stepUp?: boolean }
export const refusedSay = (a: Extract<Answer<unknown>, { ok: false }>): Said => ({ ok: false, m: a.error, stepUp: isStepUp(a.code) });

/** What the site said about a write. A money action whose second step is too old gets the button that opens the hub sign-in;
 *  this screen stays as it is, so what was typed is still there on the way back. */
export function SaidNote({ said }: { said: Said }) {
  return said.stepUp ? <InSight><StepUpNote m={said.m} /></InSight> : <Said ok={said.ok}>{said.m}</Said>;
}
function StepUpNote({ m }: { m: string }) {
  const [now, setNow] = useState<{ ok: boolean; m: string } | null>(null);
  useEffect(() => { const off = onStaffSignIn((r) => setNow(r.ok ? { ok: true, m: CONFIRMED } : { ok: false, m: r.message })); return () => { off(); }; }, []);
  return (
    <View style={{ gap: space.s }}>
      <Note kind={now?.ok ? 'ok' : 'bad'}>{now?.m ?? m}</Note>
      {now?.ok ? null : <Button kind="quiet" title="Confirm with your second step" onPress={() => { stepUpStaff().catch(() => setNow({ ok: false, m: 'The sign-in page did not open. Try again.' })); }} />}
    </View>
  );
}
