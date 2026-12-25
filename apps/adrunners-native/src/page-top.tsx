import { createContext, useContext, useState, type ReactNode } from 'react';
import { useBarTitle } from '@almash/kit/native-app/bar';

// The name of a page opened over the tabs: the page says it itself, in large, and the bar says it once that has scrolled away.
const Past = createContext(false);
const SetPast = createContext<((y: number) => void) | null>(null);
/** How far a page moves before its own title is out of sight. */
const EDGE = 48;
export function PageTop({ children }: { children: ReactNode }) {
  const [past, setPast] = useState(false);
  const [moved] = useState(() => (y: number) => setPast(y > EDGE));
  return <SetPast.Provider value={moved}><Past.Provider value={past}>{children}</Past.Provider></SetPast.Provider>;
}
/** The record beside a list: the bar belongs to the list. */
export const NoTop = ({ children }: { children: ReactNode }) => <SetPast.Provider value={null}>{children}</SetPast.Provider>;
/** For the page's own scroll view: where it is. */
export const usePageMoved = () => useContext(SetPast);
/** For the page's own title. */
export function usePageTitle(title: string | null): void {
  const top = useContext(SetPast), past = useContext(Past);
  useBarTitle(top ? title : null, !past);
}
