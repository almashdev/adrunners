import { registerRootComponent } from 'expo';
import Constants from 'expo-constants';
import { startErrorReports } from '@almash/kit/native-app/problem';
import App from './App';
import { siteUrl } from './src/brand';

// an error never closes the app, and each one reaches the site's own error list (kit native-app, REQ-112)
startErrorReports({ url: siteUrl('/api/client-error'), version: Constants.expoConfig?.version ?? '0' });
registerRootComponent(App);
