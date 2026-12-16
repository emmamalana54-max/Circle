// Browser side of Web Push for Circle. Client only: every function is safe to call during SSR and never throws.
//
// Mobile quirks this file deals with:
//  - iPhone/iPad: Web Push only exists in a site that was added to the Home Screen and opened from there (iOS/iPadOS 16.4+).
//    In a normal Safari tab `Notification` and `PushManager` are undefined, so we detect that and explain it instead of failing.
//  - Android Chrome: `new Notification()` throws; notifications must go through a service worker registration.
//  - Everywhere: push needs https (localhost is allowed) and a service worker; permission must be asked from a tap.

export type NotifySupport = 'ok' | 'ios-needs-install' | 'insecure' | 'unsupported'
export type PushState = 'unknown' | 'active' | 'inactive' | 'unconfigured' | 'error'
export type Platform = { ios: boolean; android: boolean; standalone: boolean }

const ACTIVE_KEY = 'circle:push-active'
const SW_URL = '/sw.js'

const inBrowser = () => typeof window !== 'undefined' && typeof navigator !== 'undefined'

export function getPlatform(): Platform {
  if (!inBrowser()) return { ios: false, android: false, standalone: false }
  const ua = navigator.userAgent || ''
  // iPadOS 13+ reports itself as a Mac; a Mac with a touch screen is an iPad.
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const android = /Android/i.test(ua)
  let standalone = false
  try { standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true } catch { /* ignore */ }
  return { ios, android, standalone }
}

/** Can this browser show push notifications at all, and if not, why not (so the UI can say something useful)? */
export function getNotifySupport(): NotifySupport {
  if (!inBrowser()) return 'unsupported'
  if (!window.isSecureContext) return 'insecure'
  const { ios, standalone } = getPlatform()
  const hasApis = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
  if (hasApis) return 'ok'
  return ios && !standalone ? 'ios-needs-install' : 'unsupported'
}

// ---- Local flag: "this device receives real push from the server", so the page doesn't also show a duplicate in-page alert.
export function pushActiveHere() {
  try { return window.localStorage.getItem(ACTIVE_KEY) === '1' } catch { return false }
}
function setPushActiveHere(on: boolean) {
  try { if (on) window.localStorage.setItem(ACTIVE_KEY, '1'); else window.localStorage.removeItem(ACTIVE_KEY) } catch { /* ignore */ }
}

// ---- Service worker registration
let registering: Promise<ServiceWorkerRegistration | null> | null = null
/** Registers /sw.js once (scope: the whole site). Resolves null where service workers aren't available. Safe to call repeatedly. */
export function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!inBrowser() || !('serviceWorker' in navigator) || !window.isSecureContext) return Promise.resolve(null)
  registering ??= navigator.serviceWorker
    // updateViaCache:'none' makes the browser re-check sw.js itself on every load, so a fixed worker reaches phones quickly.
    .register(SW_URL, { scope: '/', updateViaCache: 'none' })
    .catch(() => null)
  return registering
}

/** The active registration, or null. `serviceWorker.ready` never settles if registration failed, so it is raced against a timer. */
export async function readyRegistration(timeoutMs = 8000): Promise<ServiceWorkerRegistration | null> {
  if (!(await registerServiceWorker())) return null
  try {
    return await Promise.race([navigator.serviceWorker.ready, new Promise<null>(resolve => setTimeout(() => resolve(null), timeoutMs))])
  } catch { return null }
}

function keyToBytes(base64Url: string) {
  const pad = '='.repeat((4 - (base64Url.length % 4)) % 4)
  const raw = atob((base64Url + pad).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, c => c.charCodeAt(0))
}
const sameKey = (a: ArrayBuffer | null | undefined, b: Uint8Array) => {
  if (!a || a.byteLength !== b.byteLength) return false
  const x = new Uint8Array(a)
  return x.every((v, i) => v === b[i])
}

async function post(fields: Record<string, string>) {
  const form = new FormData()
  for (const [k, v] of Object.entries(fields)) form.set(k, v)
  const res = await fetch('/push-api', { method: 'POST', body: form, credentials: 'same-origin' })
  const json = await res.json().catch(() => ({}))
  return { ok: res.ok, status: res.status, error: typeof json?.error === 'string' ? (json.error as string) : '' }
}

export type EnsureResult = { state: PushState; message?: string }

/**
 * Makes sure this device has a push subscription and that the server knows about it. Does NOT ask for permission
 * (so it is safe to run on page load); returns 'inactive' when permission isn't granted. Idempotent.
 */
export async function ensurePushSubscription(): Promise<EnsureResult> {
  try {
    if (getNotifySupport() !== 'ok') { setPushActiveHere(false); return { state: 'inactive' } }
    if (Notification.permission !== 'granted') { setPushActiveHere(false); return { state: 'inactive' } }

    const keyRes = await fetch('/push-api', { credentials: 'same-origin', cache: 'no-store' })
    if (!keyRes.ok) { setPushActiveHere(false); return { state: 'error', message: 'Couldn’t reach the server to set up notifications.' } }
    const { configured, publicKey } = await keyRes.json() as { configured: boolean; publicKey: string | null }
    if (!configured || !publicKey) { setPushActiveHere(false); return { state: 'unconfigured' } }

    const reg = await readyRegistration()
    if (!reg) { setPushActiveHere(false); return { state: 'error', message: 'The notification service couldn’t start in this browser.' } }

    const key = keyToBytes(publicKey)
    let sub = await reg.pushManager.getSubscription()
    // The server's VAPID key was replaced: the old subscription can never receive from it, so start over.
    if (sub && !sameKey(sub.options?.applicationServerKey, key)) { try { await sub.unsubscribe() } catch { /* ignore */ } sub = null }
    sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key as BufferSource })

    const tz = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' } catch { return 'UTC' } })()
    const saved = await post({ action: 'subscribe', subscription: JSON.stringify(sub.toJSON()), tz })
    if (!saved.ok) { setPushActiveHere(false); return { state: 'error', message: saved.error || 'The server didn’t accept this device.' } }
    setPushActiveHere(true)
    return { state: 'active' }
  } catch (error) {
    setPushActiveHere(false)
    return { state: 'error', message: (error as Error)?.name === 'NotAllowedError' ? 'Notifications are blocked for this site.' : 'Couldn’t turn on notifications on this device.' }
  }
}

/** Stops pushes to this device (turning the switch off, or signing out) and tells the server. Never throws; gives up after a few seconds. */
export async function unsubscribeThisDevice(): Promise<void> {
  try {
    setPushActiveHere(false)
    if (!inBrowser() || !('serviceWorker' in navigator)) return
    const work = (async () => {
      const reg = await navigator.serviceWorker.getRegistration('/')
      const sub = await reg?.pushManager.getSubscription()
      if (!sub) return
      try { await post({ action: 'unsubscribe', endpoint: sub.endpoint }) } catch { /* the server also drops dead endpoints on its own */ }
      try { await sub.unsubscribe() } catch { /* ignore */ }
    })()
    await Promise.race([work, new Promise(resolve => setTimeout(resolve, 4000))])
  } catch { /* ignore */ }
}

/** Asks the server to push a test notification to this person's devices. */
export async function sendTestPush(): Promise<{ ok: boolean; message: string }> {
  try {
    const result = await post({ action: 'test' })
    return result.ok ? { ok: true, message: 'Test sent. It should appear in a few seconds.' } : { ok: false, message: result.error || 'The test couldn’t be sent.' }
  } catch { return { ok: false, message: 'Couldn’t reach the server.' } }
}
