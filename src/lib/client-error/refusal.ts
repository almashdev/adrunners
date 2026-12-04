// REQ-165 (reference platform 54b54084): the auth server's reason for a refused Google sign-in, as kept in site errors:
// no address, no long token, one line.
export function refusalText(reason: string): string {
  return reason.replace(/[^\s@]+@[^\s@]+/g, '[email]').replace(/[A-Za-z0-9_-]{24,}/g, '[token]').replace(/\s+/g, ' ').trim().slice(0, 400);
}
