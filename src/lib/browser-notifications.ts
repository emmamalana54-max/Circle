// Browser (Web Notifications API) helper for Circle. Client only: every function is safe to call during SSR and never throws.
//
// - Permission is only ever requested from `requestNotificationPermission()`, which must be called from a click/tap handler.
// - `notify()` shows a native notification with a unique `tag`, and focuses + navigates when it is clicked.
// - `claimOnce()` remembers (in localStorage) which alerts already fired, so refreshes and extra tabs don't repeat them.

export type NotifyTarget = 'calendar' | 'chat'
/** Hash used by the app's router for each target (the group chat view lives at #group-chat). */
export const TARGET_HASH: Record<NotifyTarget, string> = { calendar: '#calendar', chat: '#group-chat' }

export type NotificationEntry = { id: string; title: string; body: string; target: NotifyTarget; at: number }
export type NotifyPermission = NotificationPermission | 'unsupported'

const OFF_KEY = 'circle:notifications-off'
const SENT_KEY = 'circle:notif-sent'
const LOG_KEY = 'circle:notif-log'
const LOG_EVENT = 'circle:notif-log-changed'
const LOG_MAX = 20
const SENT_TTL_MS = 14 * 24 * 60 * 60 * 1000

function storage(): Storage | null {
  try { return typeof window === 'undefined' ? null : window.localStorage } catch { return null }
}
function readJson<T>(key: string, fallback: T): T {
  try { const raw = storage()?.getItem(key); return raw ? (JSON.parse(raw) as T) : fallback } catch { return fallback }
}
function writeJson(key: string, value: unknown) {
  try { storage()?.setItem(key, JSON.stringify(value)) } catch { /* storage full or unavailable */ }
}

export function notificationsSupported() {
  try { return typeof window !== 'undefined' && 'Notification' in window && typeof window.Notification === 'function' } catch { return false }
}

export function getNotificationPermission(): NotifyPermission {
  if (!notificationsSupported()) return 'unsupported'
  try { return Notification.permission } catch { return 'unsupported' }
}

/** The person's own on/off switch (Settings). Defaults to on once the browser permission is granted. */
export function notificationsSwitchedOff() { return storage()?.getItem(OFF_KEY) === '1' }
export function setNotificationsSwitchedOff(off: boolean) {
  try { if (off) storage()?.setItem(OFF_KEY, '1'); else storage()?.removeItem(OFF_KEY) } catch { /* ignore */ }
}

/** True when notifications can actually be shown right now. */
export function notificationsEnabled() {
  return getNotificationPermission() === 'granted' && !notificationsSwitchedOff()
}

/**
 * Asks the browser for permission. Call ONLY from a user gesture (a click on the bell or the Settings toggle), never on page load.
 * Resolves with the resulting permission and never rejects. Turns the person's own switch back on when permission is granted.
 */
export async function requestNotificationPermission(): Promise<NotifyPermission> {
  if (!notificationsSupported()) return 'unsupported'
  try {
    if (Notification.permission === 'default') {
      // Older Safari only supports the callback form; the promise form returns undefined there.
      const result = await new Promise<NotificationPermission>(resolve => {
        let settled = false
        const done = (p: NotificationPermission) => { if (!settled) { settled = true; resolve(p) } }
        try {
          const maybe = Notification.requestPermission(done) as Promise<NotificationPermission> | undefined
          if (maybe && typeof maybe.then === 'function') maybe.then(done, () => done(Notification.permission))
        } catch { done(Notification.permission) }
      })
      if (result === 'granted') setNotificationsSwitchedOff(false)
      return result
    }
    if (Notification.permission === 'granted') setNotificationsSwitchedOff(false)
    return Notification.permission
  } catch { return getNotificationPermission() }
}

// ---- Sent-alert memory (so a refresh, or another open tab, doesn't repeat an alert that already fired)
type SentMap = Record<string, number>
const sentKey = (userId: string) => `${SENT_KEY}:${userId}`

/** Returns true the first time a key is claimed (and remembers it), false if it was already claimed. */
export function claimOnce(userId: string, key: string): boolean {
  const map = readJson<SentMap>(sentKey(userId), {})
  if (map[key]) return false
  const now = Date.now()
  const next: SentMap = {}
  for (const [k, at] of Object.entries(map)) if (now - at < SENT_TTL_MS) next[k] = at
  next[key] = now
  writeJson(sentKey(userId), next)
  return true
}
/** Forgets a claim, e.g. when the notification could not be shown after all. */
export function releaseClaim(userId: string, key: string) {
  const map = readJson<SentMap>(sentKey(userId), {})
  if (!(key in map)) return
  delete map[key]
  writeJson(sentKey(userId), map)
}

// ---- Recent notifications (shown from the bell)
const logKey = (userId: string) => `${LOG_KEY}:${userId}`
export function readNotificationLog(userId: string): NotificationEntry[] {
  const list = readJson<NotificationEntry[]>(logKey(userId), [])
  return Array.isArray(list) ? list : []
}
export function clearNotificationLog(userId: string) {
  writeJson(logKey(userId), [])
  try { window.dispatchEvent(new Event(LOG_EVENT)) } catch { /* ignore */ }
}
function appendLog(userId: string, entry: NotificationEntry) {
  const list = readNotificationLog(userId).filter(e => e.id !== entry.id)
  writeJson(logKey(userId), [entry, ...list].slice(0, LOG_MAX))
  try { window.dispatchEvent(new Event(LOG_EVENT)) } catch { /* ignore */ }
}
/** Calls back when the log changes in this tab or another one. Returns an unsubscribe function. */
export function subscribeNotificationLog(callback: () => void) {
  if (typeof window === 'undefined') return () => {}
  const onStorage = (e: StorageEvent) => { if (!e.key || e.key.startsWith(LOG_KEY)) callback() }
  window.addEventListener(LOG_EVENT, callback)
  window.addEventListener('storage', onStorage)
  return () => { window.removeEventListener(LOG_EVENT, callback); window.removeEventListener('storage', onStorage) }
}

// ---- Navigation when a notification is clicked
type Navigator = (target: NotifyTarget) => void
let navigator_: Navigator | null = null
/** The app registers how to switch views, so a click doesn't need a page reload. Falls back to setting the URL hash. */
export function setNotificationNavigator(fn: Navigator | null) { navigator_ = fn }
export function navigateToTarget(target: NotifyTarget) {
  try { window.focus() } catch { /* ignore */ }
  if (navigator_) { navigator_(target); return }
  try { window.location.hash = TARGET_HASH[target] } catch { /* ignore */ }
}

export type NotifyOptions = {
  userId: string
  title: string
  body: string
  /** Unique per alert. The browser replaces a notification that has the same tag, so several open tabs show it only once. */
  tag: string
  target: NotifyTarget
}

/**
 * Shows a native notification. Returns true if one was shown. Never throws: when the API is missing, permission is not granted,
 * the person switched notifications off, or the browser refuses (e.g. Chrome on Android needs a service worker), it just returns false.
 */
export function notify({ userId, title, body, tag, target }: NotifyOptions): boolean {
  if (!notificationsEnabled()) return false
  try {
    const n = new Notification(title, { body, tag, icon: '/favicon.svg', badge: '/favicon.svg' })
    n.onclick = () => { try { n.close() } catch { /* ignore */ } navigateToTarget(target) }
    appendLog(userId, { id: tag, title, body, target, at: Date.now() })
    return true
  } catch { return false }
}
