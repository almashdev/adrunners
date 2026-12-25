# The sign-in service's public routes are closed (REQ-112)

- `infra/site.caddy` is new. Until now the platform's template was used, which passed every `/auth/v1` route to the sign-in service, so anyone could make accounts or try passwords past our own forms and limits.
- Open now: `GET health` (the DNS switch's check), `GET authorize` and `GET callback` (Google sign-in, which is off until it is set up). Every other route answers 404.
- The server asks the service on the private network only. When `AUTH_URL` holds a public address, `privateAuthUrl` uses `http://adrunners-auth:9999` instead, so sign-in keeps working and the service key never leaves the server.
- The Google link opens in a browser, so it alone uses the public address, `https://api.<domain>/auth/v1`.
- Applied by this app's next deploy. Test: `tests/unit/auth-routes.test.ts`.
