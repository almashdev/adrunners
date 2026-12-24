import { Linking, Platform } from 'react-native';
import brand from '../brand.json';
import { siteUrl } from './brand';

/** This app's page in the phone's own store. The Apple number is known once the App Store record exists (brand.json appleId); until then the site opens. */
export function openStore(): void {
  const url = Platform.OS === 'android' ? `market://details?id=${brand.bundleId}` : brand.appleId ? `itms-apps://apps.apple.com/app/id${brand.appleId}` : siteUrl('/contact');
  Linking.openURL(url).catch(() => { Linking.openURL(Platform.OS === 'android' ? `https://play.google.com/store/apps/details?id=${brand.bundleId}` : siteUrl('/contact')).catch(() => {}); });
}
