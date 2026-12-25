import { useEffect, useRef, useState, type ReactNode } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { takePaths } from '../nav';
import { Button, NothingOpen, Panes, PickedCtx, useInFront, usePanes, useSides, useTheme } from '../ui';
import { NoTop } from '../page-top';
import { space } from '../theme';

/** A list and the record picked from it. Where there is room both show; on a phone a record opens on top, as every page does. A record that
 *  was open beside the list when the phone folds stays in sight, with a way back to the list. `takes` says which paths are the list's own records. */
export function Split({ home, takes, show, children }: { home?: string; takes: (href: string) => boolean; show: (path: string) => ReactNode; children: ReactNode }) {
  const { c } = useTheme();
  const two = usePanes(), side = useSides();
  const front = useInFront(), focused = useIsFocused();
  const [open, setOpen] = useState<string | null>(null);
  const [on, setOn] = useState<string | null>(null);
  const pressed = useRef<string | null>(null);
  const takesNow = useRef(takes);
  takesNow.current = takes;
  const live = front && focused;
  useEffect(() => {
    if (!live || (!two && !open)) return;
    return takePaths((href) => {
      if (open && href === home) { setOpen(null); setOn(null); return true; } // "Back to leads" in a record
      if (!two || !takesNow.current(href)) return false;
      setOpen(href); setOn(pressed.current); return true;
    });
  }, [live, two, open, home]);
  useEffect(() => {
    if (!live || two || !open) return;
    const h = BackHandler.addEventListener('hardwareBackPress', () => { setOpen(null); return true; });
    return () => h.remove();
  }, [live, two, open]);
  return (
    <Panes open={open !== null}
      list={<PickedCtx.Provider value={two ? { on, press: (id) => { pressed.current = id; } } : null}>{children}</PickedCtx.Provider>}
      detail={(
        <View style={{ flex: 1, backgroundColor: c.bg, borderLeftWidth: two ? StyleSheet.hairlineWidth : 0, borderColor: c.line }}>
          <PickedCtx.Provider value={null}>
            <View style={{ display: two ? 'none' : 'flex', flexDirection: 'row', paddingLeft: side.left + space.xs }}><Button kind="ghost" small icon="chevron-left" title="Back to the list" onPress={() => { setOpen(null); setOn(null); }} /></View>
            {open ? <NoTop>{show(open)}</NoTop> : <NothingOpen icon="layers" title="Nothing open" body="Pick one from the list to see it here." />}
          </PickedCtx.Provider>
        </View>)} />
  );
}
