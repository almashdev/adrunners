// The staff sign-in callback (https://<site>/app/staff-callback?code=...). On a phone with the app this link opens the app (iOS
// universal link, Android App Link) and this page never loads. It is only the fallback for a phone without the app: it keeps
// the one-time code out of referrers and caches, loads nothing and is not indexable.
export const dynamic = 'force-dynamic';

const html = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><meta name="referrer" content="no-referrer"><title>Open the AdRunners app</title></head><body style="font-family:system-ui;background:#F5F3EE;color:#0D0D0D;padding:24px"><h1 style="font-size:22px">Open the AdRunners app to finish signing in</h1><p>This link finishes a sign-in that started in the AdRunners app. Install or update the app on this phone, then sign in again from the app.</p><p><a style="color:#125C8C" href="/staff">Sign in on the website instead</a></p></body></html>';

export const GET = (): Response => new Response(html, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex, nofollow', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'" } });
