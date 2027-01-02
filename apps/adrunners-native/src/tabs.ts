// A link or an alert that names a tab's page switches to that tab: it never puts a second copy of the page on top (tabs.test.ts).
let tabs: string[] = [];
let wanted: string | null = null;
const listeners = new Set<() => void>();
/** The pages the tabs on this phone show now (App.tsx). */
export const setTabs = (paths: string[]) => { tabs = paths; };
/** Ask for the tab of `path`; false when no tab shows that page. It waits while the tabs are not drawn yet. */
export function wantTab(path: string): boolean {
  if (!tabs.includes(path)) return false;
  wanted = path;
  for (const f of [...listeners]) f();
  return true;
}
export const takeTab = (): string | null => { const w = wanted; wanted = null; return w; };
export const onTab = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
