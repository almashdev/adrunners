import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { onAuthChanged, go } from '../../nav';
import { Button, H1, P, Screen, Skeleton } from '../../ui';
import { guardPath, type StaffMe } from './api';
import { staffMe } from './session';
import { StaffSignIn } from './StaffSignIn';

/** Wraps every staff screen: signed out shows staff sign-in; an Admin-only page is closed to other roles (the site
 *  redirects them to /staff). The database still decides every read and write. */
export function StaffGate({ path, children }: { path: string; children: (me: StaffMe) => ReactNode }) {
  const [me, setMe] = useState<StaffMe | null | undefined>(undefined);
  const check = useCallback(() => { staffMe().then(setMe).catch(() => setMe(null)); }, []);
  useEffect(() => { Promise.resolve().then(check); return onAuthChanged(check); }, [check]);
  if (me === undefined) return <Screen><Skeleton rows={5} /></Screen>;
  if (me === null) return <StaffSignIn />;
  if (guardPath(me, path)) return (
    <Screen>
      <H1>This is for administrators</H1>
      <P quiet>Ask an Admin if you need this page.</P>
      <Button title="Go to Overview" onPress={() => go('/staff')} />
    </Screen>
  );
  return <>{children(me)}</>;
}
