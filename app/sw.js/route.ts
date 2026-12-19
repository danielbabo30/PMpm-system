// PUSH-NOTIF — Service Worker (מוגש כ-/sw.js כי תיקיית public נעולה לכתיבה). מקבל Push ומציג התראת מערכת.
const SW = `
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('push', event => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) { data = { body: event.data && event.data.text() }; }
  event.waitUntil((async () => {
    // אם האפליקציה פתוחה ופעילה — כבר מוצג טוסט בתוכה, לא מכפילים התראה
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (wins.some(w => w.visibilityState === 'visible' && w.focused)) return;
    await self.registration.showNotification(data.title || 'PM System', {
      body: data.body || '', tag: data.tag, dir: 'rtl', lang: 'he', data: { url: data.url || '/' },
    });
  })());
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) { if ('focus' in w) { await w.focus(); if ('navigate' in w) { try { await w.navigate(url); } catch (e) {} } return; } }
    await self.clients.openWindow(url);
  })());
});
`;

export async function GET() {
  return new Response(SW, { headers: { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-cache', 'Service-Worker-Allowed': '/' } });
}
