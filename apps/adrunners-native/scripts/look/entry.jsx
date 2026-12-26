import React from 'react';
import { createRoot } from 'react-dom/client';
import { startVoice } from '@almash/kit/native-app/Speak';
import App from '../../App';
import { authChanged, go, navigationRef } from '../../src/nav';
import { getStaffToken } from '../../src/screens/staff/session';
import { getToken } from '../../src/session';

// as index.ts does, so the voice buttons are looked at too
startVoice({ base: `${location.origin}/api/m/v1`, name: 'AdRunners', getToken: async () => (await getStaffToken()) ?? getToken() });
Object.assign(window, { __go: go, __auth: authChanged, __nav: navigationRef });
createRoot(document.getElementById('root')).render(<App />);
