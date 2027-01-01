import 'server-only';

// Server-side settings from the environment. Nothing here reaches the browser.
const v = (k: string): string => (process.env[k] ?? '').trim();
export const env = {
  /** Which site this is. A built server that was not told counts as the live one, so test providers can never run there by mistake. */
  get appEnv() { return v('APP_ENV') || (process.env.NODE_ENV === 'production' ? 'production' : 'development'); },
  get isProduction() { return this.appEnv === 'production'; },
  get databaseUrl() { return v('DATABASE_URL'); },
  get sessionSecret() { return v('SESSION_SECRET'); },
  get hubInternalUrl() { return v('HUB_INTERNAL_URL'); },
  get hubPublicUrl() { return v('HUB_PUBLIC_URL') || v('HUB_INTERNAL_URL'); },
  get hubIssuer() { return v('HUB_ISSUER') || undefined; },
  /** keys the hub signs with when it calls this app (current and next during a rotation) */
  get hubKeys(): Record<string, string | undefined> {
    const ring: Record<string, string | undefined> = {};
    if (v('HUB_KEY_ID')) ring[v('HUB_KEY_ID')] = v('HUB_KEY_SECRET') || undefined;
    if (v('HUB_KEY_ID_NEXT')) ring[v('HUB_KEY_ID_NEXT')] = v('HUB_KEY_SECRET_NEXT') || undefined;
    return ring;
  },
  /** the key this app signs with when it calls the hub */
  get bizKey() { return { id: v('BIZ_KEY_ID'), secret: v('BIZ_KEY_SECRET') }; },
  get turnstileSecret() { return v('TURNSTILE_SECRET') || undefined; },
  /** signs the emails the mail worker hands over (at least 32 characters); empty keeps the door shut */
  get mailInSecret() { return v('MAIL_IN_SECRET'); },
  get tickSecret() { return v('TICK_SECRET'); },
  get visitorSalt() { return v('VISITOR_SALT') || v('SESSION_SECRET'); },
  get linkSecret() { return v('LINK_SECRET') || v('SESSION_SECRET'); },
  /** Apple Team ID of Almash Corp (the app's universal links); empty until the Apple account exists. */
  get appleTeamId() { return v('APPLE_TEAM_ID') || undefined; },
  /** SHA-256 fingerprints of the Android signing certificates, comma separated; empty until the Play app exists. */
  get androidCertSha256() { return v('ANDROID_CERT_SHA256') || undefined; },
  /** Apple Wallet pass (the five values come from the Apple Developer account; owner steps in docs/apps/publish.md). */
  get wallet() { return { cert: v('WALLET_PASS_CERT'), key: v('WALLET_PASS_KEY'), wwdr: v('WALLET_WWDR_CERT'), passTypeId: v('WALLET_PASS_TYPE_ID'), teamId: v('WALLET_TEAM_ID') }; },
  get snsTopicArn() { return v('AWS_SES_SNS_TOPIC_ARN') || undefined; },
  raw: v
};
export const SLUG = 'adrunners';
