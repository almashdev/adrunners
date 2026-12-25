# The sign-in service's public routes are closed (REQ-112)

- `infra/site.caddy` is new. Until now the platform's template was used, which passed every `/auth/v1` route to the sign-in service, so anyone could make accounts or try passwords past our own forms and limits.
- Open now: `GET health` (the DNS switch's check), `GET authorize` and `GET callback` (Google sign-in, which is off until it is set up). Every other route answers 404.
- The server must ask the service on the private network: `AUTH_URL` is `http://adrunners-auth:9999`. With a public address there, sign-in stops at the next deploy.
- For the day Google is turned on: `googleUrl` builds the browser's address from `AUTH_URL`, which a browser cannot open. It needs the public address `https://api.<domain>/auth/v1` for that one link.
- Applied by this app's next deploy. Test: `tests/unit/auth-routes.test.ts`.
