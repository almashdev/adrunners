// AdRunners alerts (0110). This worker only shows the alerts the site sends and opens their page. It has no fetch handler
// and caches nothing: every page always comes from the site. It is registered when a person turns alerts on.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch { /* shown with the words below */ }
  event.waitUntil(self.registration.showNotification(typeof d.title === 'string' && d.title ? d.title : 'AdRunners', {
    body: typeof d.body === 'string' ? d.body : '',
    tag: typeof d.tag === 'string' ? d.tag : undefined,
    data: { url: typeof d.url === 'string' ? d.url : '/' },
    icon: '/icon-192.png'
  }));
});

// A tap goes to a window that already shows the page (or a page under it), else opens a new one. An open window is never
// moved to another page: something may be typed there. An alert about one row (?on=) the window does not show opens its own
// window, on the page that window has (a distributor's page is under their private key). Only pages of this site.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  let url = new URL('/', self.location.origin);
  try {
    const u = new URL((event.notification.data || {}).url || '/', self.location.origin);
    if (u.origin === self.location.origin) url = u;
  } catch { /* the home page */ }
  event.waitUntil((async () => {
    const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const there = open.find((c) => { const u = new URL(c.url); return u.origin === url.origin && (u.pathname === url.pathname || (url.pathname !== '/' && u.pathname.startsWith(`${url.pathname}/`))); });
    const on = url.searchParams.get('on');
    if (there && (!on || new URL(there.url).searchParams.get('on') === on)) { await there.focus(); return; }
    await self.clients.openWindow(there ? new URL(there.url).pathname + url.search + url.hash : url.href);
  })());
});

// The browser replaced the push address: subscribe again with the same key. The next page of the portal sends the new address.
self.addEventListener('pushsubscriptionchange', (event) => {
  const options = event.oldSubscription && event.oldSubscription.options;
  if (options) event.waitUntil(self.registration.pushManager.subscribe(options).catch(() => undefined));
});
