import { useSyncExternalStore } from 'react';
import { useTheme } from '../ui';

// "Pause animations" (the site's footer control): one switch for every looping motion. Reduced motion in the phone's settings does the same.
let paused = false;
const subs = new Set<() => void>();
export const setPaused = (v: boolean) => { paused = v; subs.forEach((f) => f()); };
export const usePaused = (): boolean => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => paused, () => paused);
/** True when motion should stand still: the phone asks for reduced motion, or the person paused animations. */
export function useStill(): boolean { const { reduce } = useTheme(); return reduce || usePaused(); }
