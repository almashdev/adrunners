import { useMemo } from 'react';
import type { BarConfig } from '@almash/kit/native-app/bar';
import { BAR_MAP, barLinks } from './bar-map';
import { go, goBack, goStart, isDeep, navigationRef } from './nav';

/** The kit's bar for the pages over the tabs: the system's own on an iPhone, the drawn one on Android. */
export function useBar(roles: string[]): BarConfig {
  return useMemo(() => ({
    map: BAR_MAP, back: goBack, canGoBack: () => navigationRef.isReady() && navigationRef.canGoBack(), home: () => go('/'),
    buttons: (at) => {
      const to = barLinks('path' in at ? at.path : '/', roles);
      const link = (label: string, href: string | null, look = {}) => (href ? { label, ...look, onPress: () => go(href) } : null);
      return {
        alerts: link('Alerts', to.alerts), account: link('Your account', to.account),
        todos: link('To do', to.todos, { sf: 'checklist', icon: 'tick' }), help: link(to.help === '/contact' ? 'Contact us' : 'Guide', to.help),
        start: isDeep() ? { label: 'Back to the start', sf: 'house', icon: 'home', onPress: goStart } : null
      };
    }
  }), [roles]);
}
