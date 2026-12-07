// The brand name and domain live in brand.json only (adrunners.ca may change). Everything in app.json that names them is derived here.
const base = require('./app.json').expo;
const brand = require('./brand.json');
module.exports = () => ({
  ...base,
  name: brand.name,
  slug: base.slug,
  scheme: brand.scheme,
  ios: { ...base.ios, bundleIdentifier: brand.bundleId, associatedDomains: [`applinks:${brand.domain}`],
    infoPlist: { ...base.ios.infoPlist, NSFaceIDUsageDescription: `${brand.name} uses Face ID to unlock your account on this phone.` } },
  android: { ...base.android, package: brand.bundleId,
    intentFilters: [{ action: 'VIEW', autoVerify: true, data: [{ scheme: 'https', host: brand.domain }], category: ['BROWSABLE', 'DEFAULT'] }] },
  extra: { ...base.extra, apiBase: `https://${brand.domain}/api/m/v1` }
});
