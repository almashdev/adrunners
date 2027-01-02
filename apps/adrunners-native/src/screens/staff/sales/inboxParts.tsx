import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import type { Answer } from '../../../api';
import { useCall } from './shared';
import { salesApi } from './salesSession';

type Body = Record<string, unknown>;
/** One inbox call as an Answer: a refusal the site answers with 200 is an error here too. */
export async function ask<T>(body: Body): Promise<Answer<T>> {
  const r = await salesApi.inbox<T>(body);
  if (!r.ok) return r;
  return r.data.ok ? { ok: true, data: (r.data.data ?? {}) as T } : { ok: false, error: r.data.error ?? 'That did not work. Try again.' } as Answer<T>;
}

/** A read that loads again every few seconds while the screen is in front (0 for once). */
export function useAsk<T>(body: Body, every = 0) {
  const key = JSON.stringify(body), s = useCall<T>(() => ask<T>({ action: 'read', ...body }), [], key), front = useIsFocused(), { reload } = s;
  useEffect(() => {
    if (!front || !every) return;
    const t = setInterval(() => { if (AppState.currentState === 'active') void reload(); }, every);
    return () => clearInterval(t);
  }, [front, every, reload]);
  return s;
}

/** What is typed, once the typing stops. */
export function useSettled(text: string): string {
  const [v, setV] = useState(text);
  useEffect(() => { const t = setTimeout(() => setV(text), 350); return () => clearTimeout(t); }, [text]);
  return v;
}
