/* Circle service worker: receives Web Push messages and shows them as real system notifications.
 *
 * Why a service worker? Mobile browsers (Chrome on Android, Safari on iOS) do not let a page create notifications with
 * `new Notification()`, and a page can't run at all once it is closed. A push message wakes this worker up instead,
 * and `registration.showNotification()` is the one call every mobile browser accepts.
 *
 * It deliberately has no `fetch` handler and no cache: it never touches page or media requests, so it can't serve stale
 * or private content. It is served from /sw.js (see next.config.ts headers) so its scope is the whole site.
 */
const SW_VERSION = 'circle-sw-1'

self.addEventListener('install', () => { self.skipWaiting() })
self.addEventListener('activate', event => { event.waitUntil(self.clients.claim()) })

const ICON = '/icons/icon-192.png'
const BADGE = '/icons/badge-96.png' // Android status-bar icon: must be a white silhouette on transparent

/** WebKit (iPhone/iPad Home Screen apps, Safari) revokes a push subscription that receives a push without showing a notification. */
function mustAlwaysShow() {
  const ua = (self.navigator && self.navigator.userAgent) || ''
  if (/iPhone|iPad|iPod/.test(ua)) return true
  return /Macintosh/.test(ua) && /Safari/.test(ua) && !/Chrome|Chromium|Edg|Firefox|OPR/.test(ua)
}

async function appIsInForeground() {
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
  return windows.some(c => c.visibilityState === 'visible' && c.focused)
}

function readPayload(event) {
  const fallback = { title: 'Circle', body: 'You have a new notification.' }
  if (!event.data) return fallback
  try { return { ...fallback, ...event.data.json() } } catch { /* not JSON */ }
  try { const body = event.data.text(); return body ? { ...fallback, body } : fallback } catch { return fallback }
}

self.addEventListener('push', event => {
  const p = readPayload(event)
  const tag = String(p.tag || `circle-${Date.now()}`) // renotify:true throws without a tag
  const options = {
    body: String(p.body || ''),
    icon: p.icon || ICON,
    badge: p.badge || BADGE,
    tag,
    // Same tag normally collapses silently; renotify makes a repeat alert buzz/pop again instead of updating in place.
    renotify: true,
    // Android only (iOS ignores it). Short-long-short reads as "a message", not a system hiccup.
    vibrate: [200, 100, 200],
    silent: false,
    timestamp: Number(p.ts) || Date.now(),
    data: { url: p.url || '/', target: p.target || null, kind: p.kind || null },
  }
  event.waitUntil((async () => {
    // Already looking at the app (and not on iOS, which needs every push shown): the in-app toast covers it. Test pushes always show.
    if (p.kind !== 'test' && !mustAlwaysShow() && await appIsInForeground()) return
    await self.registration.showNotification(String(p.title || 'Circle'), options)
  })())
})

self.addEventListener('notificationclick', event => {
  const notification = event.notification
  const data = notification.data || {}
  notification.close()
  let target = new URL('/', self.location.origin)
  try {
    const wanted = new URL(data.url || '/', self.location.origin)
    // Only ever open pages of this site, whatever a payload says.
    if (wanted.origin === self.location.origin) target = wanted
  } catch { /* keep the home page */ }
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const mine = windows.filter(c => { try { return new URL(c.url).origin === self.location.origin } catch { return false } })
    // Prefer a window that is already visible, then any open window of the app.
    const client = mine.find(c => c.visibilityState === 'visible') || mine[0]
    if (client) {
      try { await client.focus() } catch { /* focus can be refused; carry on */ }
      let samePage = false
      try { samePage = new URL(client.url).pathname === target.pathname } catch { /* ignore */ }
      if (samePage) {
        // The app switches view itself (no reload), see ServiceWorkerRegister.
        client.postMessage({ type: 'circle:navigate', url: target.pathname + target.search + target.hash, target: data.target || null })
        return
      }
      try { if ('navigate' in client) { await client.navigate(target.href); return } } catch { /* fall through to a new window */ }
    }
    if (self.clients.openWindow) await self.clients.openWindow(target.href)
  })())
})

// The browser can rotate a push subscription (or drop it). Re-subscribe with the same key and tell the server, no user action needed.
self.addEventListener('pushsubscriptionchange', event => {
  event.waitUntil((async () => {
    try {
      let key = event.oldSubscription && event.oldSubscription.options && event.oldSubscription.options.applicationServerKey
      if (!key) {
        const res = await fetch('/push-api', { credentials: 'same-origin', cache: 'no-store' })
        const json = await res.json()
        if (!json.publicKey) return
        const pad = '='.repeat((4 - (json.publicKey.length % 4)) % 4)
        const raw = atob((json.publicKey + pad).replace(/-/g, '+').replace(/_/g, '/'))
        key = Uint8Array.from(raw, c => c.charCodeAt(0))
      }
      const sub = event.newSubscription || await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
      const form = new FormData()
      form.set('action', 'subscribe')
      form.set('subscription', JSON.stringify(sub.toJSON()))
      form.set('tz', Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC')
      await fetch('/push-api', { method: 'POST', body: form, credentials: 'same-origin' })
    } catch { /* the app re-syncs the subscription the next time it opens */ }
  })())
})
