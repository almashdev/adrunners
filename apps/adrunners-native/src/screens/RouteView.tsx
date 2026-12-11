import { resolve } from '../routes';
import { SCREENS } from './registry';

/** The screen for a site path, from parity.json. Used by tabs and by the Route stack screen. */
export function RouteView({ path }: { path: string }) {
  const r = resolve(path);
  const S = SCREENS[r.screen] ?? SCREENS.PageScreen!;
  return <S key={path} path={path} params={r.params} />;
}
