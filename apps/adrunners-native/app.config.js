// The brand name and domain live in brand.json only (it may change: scripts/set-domain.mjs). Everything in app.json that names them is derived here.
const brand = require('./brand.json');
const site = brand.site ?? `https://${brand.domain}`; // `site` only in the Simulator check (scripts/saved-site.mjs)
// the picker writes the same line as expo-audio, and `false` would block the microphone for both
const MIC = `${brand.name} uses the microphone when you press Speak or Fill by voice, to turn your words into text.`;
module.exports = ({ config: base }) => ({
  ...base,
  name: brand.name,
  slug: base.slug,
  scheme: brand.scheme,
  ios: { ...base.ios, bundleIdentifier: brand.bundleId, associatedDomains: [`applinks:${brand.domain}`],
    infoPlist: { ...base.ios.infoPlist, NSFaceIDUsageDescription: `${brand.name} uses Face ID to unlock your account on this phone.`,
      NSCameraUsageDescription: `${brand.name} uses the camera when you take a photo of your artwork or of a delivery route.`,
      NSPhotoLibraryUsageDescription: `${brand.name} reads the photo you pick as your artwork.` } },
  android: { ...base.android, package: brand.bundleId,
    // Google Maps for the live area map: the key is read from the build environment, never kept in the repo (docs/apps/publish.md)
    config: { googleMaps: { apiKey: process.env.GOOGLE_MAPS_ANDROID_KEY ?? '' } },
    intentFilters: [{ action: 'VIEW', autoVerify: true, data: [...brand.linkExact.map((p) => ({ scheme: 'https', host: brand.domain, pathPattern: `/${p}` })), ...brand.linkPrefixes.map((p) => ({ scheme: 'https', host: brand.domain, pathPrefix: `/${p}` }))], category: ['BROWSABLE', 'DEFAULT'] }] },
  plugins: [...(base.plugins ?? []), ['expo-audio', { microphonePermission: MIC, enableBackgroundPlayback: false }],
    // only while the app is open: a distributor's start and route photos. Never in the background.
    ['expo-location', { locationWhenInUsePermission: `${brand.name} adds the place to your delivery route photos. It is read only while you work on a route in the app.`, locationAlwaysAndWhenInUsePermission: false, locationAlwaysPermission: false, isAndroidBackgroundLocationEnabled: false, motionUsagePermission: false }],
    ['expo-image-picker', { photosPermission: `${brand.name} reads the photo you pick as your artwork.`, cameraPermission: `${brand.name} uses the camera when you take a photo of your artwork or of a delivery route.`, microphonePermission: MIC }]],
  extra: { ...base.extra, apiBase: `${site}/api/m/v1` }
});
