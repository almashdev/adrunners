import { Platform } from 'react-native';
import { API_BASE, BUILD } from './session';

/** A screen that broke tells the site (its error list), with the words of the error only: no names, no page contents. */
export function reportCrash(e: Error): void {
  const root = API_BASE.replace(/\/m\/v1$/, '');
  fetch(`${root}/client-error`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ message: `Phone app ${Platform.OS} build ${BUILD}: ${String(e?.message ?? e).slice(0, 300)}`, path: '/app' }) }).catch(() => {});
}
