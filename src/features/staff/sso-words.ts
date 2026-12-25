// Why a staff sign-in did not finish, in the words the person sees: the site's /sso/denied page and the native app
// (apps/adrunners-native/src/screens/staff/words.ts keeps a copy; a unit test fails when the two drift). Pure code.
export const SSO_DENIED: Record<string, string> = {
  state: 'The sign-in took too long or was started in another tab. Start again.', hub: 'The sign-in service did not answer. Try again shortly.',
  second_step: 'Staff sign-in needs your second step. Turn it on in the Almash hub, then sign in again.', role: 'Your account has no role at AdRunners. Ask an Admin to add you.',
  fresh: 'The hub did not ask for your second step again, so money stays closed. Start again.',
  suspended: 'Your AdRunners access is switched off. Ask an Admin.', token: 'The sign-in could not be verified. Start again.'
}
