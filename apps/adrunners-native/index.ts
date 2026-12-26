import { registerRootComponent } from 'expo';
import Constants from 'expo-constants';
import { startErrorReports } from '@almash/kit/native-app/problem';
import { getMessaging, setBackgroundMessageHandler } from '@react-native-firebase/messaging';
import { startVoice } from '@almash/kit/native-app/Speak';
import App from './App';
import { siteUrl } from './src/brand';
import { glance } from './src/glance';
import { API_BASE, getToken } from './src/session';
import { BUILD_HEADERS } from './src/screens/partner/session';
import { getStaffToken } from './src/screens/staff/session';

// an error never closes the app, and each one reaches the site's own error list (kit native-app, REQ-112)
startErrorReports({ url: siteUrl('/api/client-error'), version: Constants.expoConfig?.version ?? '0' });
// "Speak instead of typing" and "Fill by voice" for staff and advertisers who are signed in (REQ-112)
startVoice({ base: API_BASE, name: 'AdRunners', getToken: async () => (await getStaffToken()) ?? getToken(), headers: () => BUILD_HEADERS });
// an alert that arrives while the app is closed also renews the widget and the card
setBackgroundMessageHandler(getMessaging(), () => glance.run(true));
registerRootComponent(App);
