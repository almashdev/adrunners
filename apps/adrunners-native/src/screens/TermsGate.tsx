import { useCallback, useEffect, useState } from 'react';
import { Modal, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import type { TermsPending } from '../api';
import { siteUrl } from '../brand';
import { api } from '../session';
import { Button, Header, Note, P, Screen, Small, success, useTheme } from '../ui';
import { PageScreen } from './PageScreen';

/** "We have updated our terms": what changed, the terms themselves behind a tap, one button. The answer is logged on the account. */
export function TermsGate() {
  const { reduce } = useTheme();
  const enter = reduce ? 'none' : 'slide';
  const [t, setT] = useState<TermsPending | null>(null);
  const load = useCallback(async () => { const r = await api.terms(); if (r.ok) setT(r.data.pending); }, []);
  useEffect(() => { Promise.resolve().then(load); }, [load]);
  if (!t) return null;
  return <Modal animationType={enter} visible onRequestClose={() => {}} supportedOrientations={['portrait', 'landscape']}><SafeAreaProvider><Ask t={t} done={() => setT(null)} /></SafeAreaProvider></Modal>;
}
function Ask({ t, done }: { t: TermsPending; done: () => void }) {
  const { c } = useTheme();
  const side = useSafeAreaInsets();
  const [read, setRead] = useState(false); const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  async function agree() { setBusy(true); const r = await api.acceptTerms(t.version); setBusy(false); if (r.ok) { success(); done(); } else setErr(r.error); }
  return (
    <View style={{ flex: 1, paddingTop: side.top, backgroundColor: c.bg }}>
      {read ? <><View style={{ flex: 1 }}><PageScreen path={t.url} params={{}} /></View><View style={{ padding: 12, paddingBottom: 12 + side.bottom, backgroundColor: c.card }}><Button title="Back to what changed" onPress={() => setRead(false)} /></View></>
        : (
          <Screen foot={<>{err ? <Note kind="bad">{err}</Note> : null}<Button title="I agree" busy={busy} onPress={agree} /><Button kind="quiet" title="Read the terms" onPress={() => setRead(true)} /></>}>
            <Header title="We have updated our terms" />
            <Small>{`Published ${t.published}`}</Small>
            <P>{t.summary}</P>
          </Screen>)}
    </View>
  );
}
