// Why an Almash login did not sign anyone in: the website's words (kit customerSignInNotice). The website's unit test
// (tests/unit/almash-login.test.ts) keeps the two the same; the kit's own file reads server code, so the app cannot import it.
export const ALMASH_WORDS: Record<string, string> = {
  no_account: 'There is no account here for that email address yet.',
  closed: 'The account for that email address is closed. Contact us to open it again.',
  switched_off: 'The Almash login is switched off here right now. Sign in below.',
  cancelled: 'You did not share your email address, so nothing changed. Sign in below, or try again.',
  expired: 'That sign-in took too long or was started in another browser. Try again.',
  unavailable: 'The Almash login does not answer right now. Sign in below, or try again in a few minutes.'
};
export const almashWords = (reason: string): string => (Object.hasOwn(ALMASH_WORDS, reason) ? ALMASH_WORDS[reason]! : ALMASH_WORDS.expired!);
