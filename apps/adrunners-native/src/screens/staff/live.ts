// Live refresh, as the site's Live topics (src/features/staff/Live.tsx): every 20 seconds while the screen is focused and the
// app is in front, read the topic versions and reload when one of the screen's topics moved.
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { useInFront } from '../../ui';
import { useBack } from '../../Offline';
import { movedTopics } from './api';
import { staffApi } from './session';

export const LIVE_EVERY_MS = 20_000;
export function useLive(topics: string[], reload: () => void): void {
  const shown = useInFront(), focused = useIsFocused() && shown; // a tab kept open behind another one stays quiet
  useBack(reload);
  const last = useRef<Record<string, number> | null>(null);
  const key = topics.join(',');
  useEffect(() => {
    if (!focused || !key) return;
    let alive = true;
    const tick = async () => {
      if (AppState.currentState !== 'active') return;
      const r = await staffApi.live();
      if (!alive || !r.ok) return;
      if (movedTopics(last.current, r.data.versions, key.split(','))) reload();
      last.current = r.data.versions;
    };
    tick();
    const t = setInterval(tick, LIVE_EVERY_MS);
    return () => { alive = false; clearInterval(t); };
  }, [focused, key, reload]);
}
