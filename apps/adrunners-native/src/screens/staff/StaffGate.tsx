import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { onAuthChanged, go } from '../../nav';
import { Button, Empty, Failed, Screen, Skeleton } from '../../ui';
import { useBack } from '../../Offline';
import { guardPath, type StaffMe } from './api';
import { staffMe } from './session';
import { StaffSignIn } from './StaffSignIn';

/** Wraps every staff screen: signed out shows staff sign-in; an Admin-only page is closed to other roles (the site
 *  redirects them to /staff). The database still decides every read and write. */
export function StaffGate({ path, children }: { path: string; children: (me: StaffMe) => ReactNode }) {
  const [me, setMe] = useState<StaffMe | null | 'away' | undefined>(undefined);
  const check = useCallback(() => { staffMe().then(setMe).catch(() => setMe(null)); }, []);
  useEffect(() => { Promise.resolve().then(check); return onAuthChanged(check); }, [check]);
  useBack(check);
  if (me === undefined) return <Screen><Skeleton rows={5} /></Screen>;
  if (me === 'away') return <Screen><Failed text="No connection. Check your signal and try again." onRetry={check} /></Screen>;
  if (me === null) return <StaffSignIn />;
  if (guardPath(me, path)) return (
    <Screen>
      <Empty icon="lock" title="This is for administrators" body="Ask an Admin if you need this page." />
      <Button title="Go to Overview" onPress={() => go('/staff')} />
    </Screen>
  );
  return <>{children(me)}</>;
}
