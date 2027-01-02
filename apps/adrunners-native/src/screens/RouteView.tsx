import { useEffect } from 'react';
import { isList, recordOf } from '../routing';
import { resolve, TABLE } from '../routes';
import { SCREENS } from './registry';
import { askRow } from '@almash/kit/native-app/row-first';
import { Split } from './Split';
import { getStaffToken, staffApi } from './staff/session';

/** The screen for a site path, from parity.json. Used by tabs and by the Route stack screen. A staff list keeps the record picked from it beside it where there is room. */
export function RouteView({ path }: { path: string }) {
  askRow(path);   // an alert's ?on=<id>: the lists of this page begin with that row
  const r = resolve(path);
  useEffect(() => { if (path.startsWith('/staff')) void getStaffToken().then((t) => (t ? staffApi.seen(path) : null)).catch(() => null); }, [path]);
  const S = SCREENS[r.screen] ?? SCREENS.PageScreen!;
  const page = <S key={path} path={path} params={r.params} />;
  return isList(path, TABLE) ? <Split key={path} home={r.pattern} takes={(href) => recordOf(r.pattern, href, TABLE)} show={(p) => <RouteView path={p} />}>{page}</Split> : page;
}
