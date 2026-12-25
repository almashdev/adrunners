// Advertiser sign-in: the interface every adapter fills (the real one talks to the business's own auth service, the
// fake keeps people in memory for the local stack and the tests).
export interface AuthUser { id: string; email: string; name?: string }
/** `firstProof`: this sign-in was the first proof that the person owns the address. Any password on the account was set before
 *  that, possibly by someone else, so the adapter has already replaced it; the caller ends every older session. Never set for the
 *  confirmation link of a sign-up, which keeps the password that was just chosen. */
export interface AuthSession { accessToken: string; user: AuthUser; firstProof?: true }
export type AuthFail = { ok: false; reason: 'invalid' | 'exists' | 'weak' | 'expired' | 'down'; message: string };
export type AuthResult<T> = { ok: true; value: T } | AuthFail;
export type LinkKind = 'signup' | 'magiclink' | 'recovery';

export interface AuthAdapter {
  /** Makes the account (not yet confirmed) and returns the one-time token for the confirmation email. */
  /** Makes the account without a usable password: the person chooses one after the link in the email proves the address. */
  signUp(email: string, name: string): Promise<AuthResult<{ tokenHash: string }>>;
  /** A one-time sign-in token for this address. The account is made when it does not exist yet. */
  magicLink(email: string): Promise<AuthResult<{ tokenHash: string; kind: LinkKind }>>;
  /** A one-time token to choose a new password. `value` is null when no account has this address (the caller answers the same either way). */
  recovery(email: string): Promise<AuthResult<{ tokenHash: string } | null>>;
  /** Trades a one-time token for a session. Each token works once. An address proven here for the first time by a sign-in or reset link loses the password it had. */
  verify(tokenHash: string, kind: LinkKind): Promise<AuthResult<AuthSession>>;
  password(email: string, password: string): Promise<AuthResult<AuthSession>>;
  setPassword(accessToken: string, password: string): Promise<AuthResult<true>>;
  /** Where to send the browser for Google sign-in, or null when Google is not set up. */
  googleUrl(redirectTo: string, challenge: string): string | null;
  exchange(code: string, verifier: string): Promise<AuthResult<AuthSession>>;
  /** Removes the person from the auth service (delete my account). True when gone, or already gone. */
  deleteUser(id: string): Promise<boolean>;
}

export const fail = (reason: AuthFail['reason'], message: string): AuthFail => ({ ok: false, reason, message });
export const WORDS = {
  invalid: 'That email and password do not match. Try again, or ask for a sign-in link.',
  exists: 'That address already has an account. Sign in, or ask for a sign-in link.',
  weak: 'Choose a password of at least 10 characters.',
  expired: 'That link has expired or was already used. Ask for a new one.',
  unconfirmed: 'Confirm your email address first: open the link we sent you, or ask for a sign-in link.',
  down: 'Sign-in is not available right now. Try again in a moment.'
} as const;
