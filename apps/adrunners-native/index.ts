import { registerRootComponent } from 'expo';
import Constants from 'expo-constants';
import { startErrorReports } from '@almash/kit/native-app/problem';
import { getMessaging, setBackgroundMessageHandler } from '@react-native-firebase/messaging';
import App from './App';
import { siteUrl } from './src/brand';
import { glance } from './src/glance';

// an error never closes the app, and each one reaches the site's own error list (kit native-app, REQ-112)
startErrorReports({ url: siteUrl('/api/client-error'), version: Constants.expoConfig?.version ?? '0' });
// an alert that arrives while the app is closed also renews the widget and the card
setBackgroundMessageHandler(getMessaging(), () => glance.run(true));
registerRootComponent(App);
