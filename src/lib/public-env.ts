import 'server-only';

// Public keys (the Turnstile site key, the Stripe publishable key) are read when a request arrives, never when the site
// is built. A key set on the server after the build therefore works at once, and the one image runs everywhere.
// The names are looked up by a computed key so the bundler cannot inline them: `process.env.NEXT_PUBLIC_X` is replaced
// by its build-time value, `process.env[name]` is not. The plain name wins; the NEXT_PUBLIC_ name still works.
const read = (name: string): string => (process.env[name] ?? '').trim();
const pick = (plain: string): string => read(plain) || read(`NEXT_PUBLIC_${plain}`);

export interface PublicEnv { turnstileSiteKey: string; stripePublishableKey: string }
export const publicEnv = (): PublicEnv => ({ turnstileSiteKey: pick('TURNSTILE_SITE_KEY'), stripePublishableKey: pick('STRIPE_PUBLISHABLE_KEY') });
