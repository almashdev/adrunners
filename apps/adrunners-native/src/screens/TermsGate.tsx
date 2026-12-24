import { useCallback, useEffect, useState } from 'react';
import { Linking, Modal } from 'react-native';
import type { TermsPending } from '../api';
import { siteUrl } from '../brand';
import { api } from '../session';
import { Button, H1, Note, P, Screen, success } from '../ui';

/** "We have updated our terms": what changed, the link to read them, one button. The answer is logged on the account. */
export function TermsGate() {
  const [t, setT] = useState<TermsPending | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => { const r = await api.terms(); if (r.ok) setT(r.data.pending); }, []);
  useEffect(() => { Promise.resolve().then(load); }, [load]);
  if (!t) return null;
  return (
    <Modal animationType="slide" visible onRequestClose={() => {}}>
      <Screen>
        <H1>We have updated our terms</H1>
        <P quiet>Published {t.published}</P>
        <P>{t.summary}</P>
        <Button kind="quiet" title="Read the terms" onPress={() => Linking.openURL(siteUrl(t.url))} />
        {err ? <Note kind="bad">{err}</Note> : null}
        <Button title="I agree" onPress={async () => { const r = await api.acceptTerms(t.version); if (r.ok) { success(); setT(null); } else setErr(r.error); }} />
      </Screen>
    </Modal>
  );
}
