'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  claimOnce, clearNotificationLog, getNotificationPermission, notificationsSwitchedOff, notify, readNotificationLog, releaseClaim,
  requestNotificationPermission, setNotificationsSwitchedOff, showLocalTest, subscribeNotificationLog, type NotificationEntry, type NotifyPermission,
} from '@/lib/browser-notifications'
import {
  ensurePushSubscription, getNotifySupport, getPlatform, pushActiveHere, sendTestPush, unsubscribeThisDevice,
  type NotifySupport, type PushState,
} from '@/lib/push-client'

/** Plain-language steps for unblocking notifications, for the phone or browser the person is on. */
function blockedHelp() {
  const { ios, android, standalone } = getPlatform()
  if (ios) return 'Notifications are blocked for Circle. Open the Settings app → Notifications → Circle and turn on Allow Notifications, then come back.'
  if (android && standalone) return 'Notifications are blocked for Circle. Press and hold the Circle icon → App info → Notifications, turn them on, then come back.'
  if (android) return 'Notifications are blocked for this site. Tap the lock icon in the address bar (or ⋮ → Settings → Site settings → Notifications), set Circle to Allow, then reload this page.'
  return 'Notifications are blocked for this site. Click the lock icon in the address bar, set Notifications to Allow, then reload this page.'
}

function unsupportedHelp(support: NotifySupport) {
  if (support === 'ios-needs-install') return 'On iPhone and iPad, notifications only work once Circle is on your Home Screen. Tap the Share button in Safari, choose “Add to Home Screen”, open Circle from there, then turn notifications on. (Needs iOS/iPadOS 16.4 or newer.)'
  if (support === 'insecure') return 'Notifications need a secure connection. Open Circle with an https:// address (a plain http:// address on your network won’t work).'
  return 'This browser can’t show notifications. Try Chrome or Edge on Android, Safari 16.4+ on iPhone (added to the Home Screen), or a current desktop browser.'
}

/**
 * Permission + on/off state for the bell and Settings. Reading the permission never prompts; only `request()` / `setEnabled(true)` do,
 * and they must be called straight from a click/tap handler (the permission prompt is the very first thing they do).
 *
 * Turning notifications on has three parts: the browser permission, the service worker, and a Web Push subscription saved on the server.
 * Someone who had already allowed notifications before push existed is subscribed automatically on load (no new prompt).
 */
export function useBrowserNotifications(userId: string | null) {
  const [permission, setPermission] = useState<NotifyPermission>('default')
  const [support, setSupport] = useState<NotifySupport>('ok')
  const [pushState, setPushState] = useState<PushState>('unknown')
  const [pushMessage, setPushMessage] = useState('')
  const [switchedOff, setSwitchedOff] = useState(false)
  const [recent, setRecent] = useState<NotificationEntry[]>([])
  const [testing, setTesting] = useState(false)

  const sync = useCallback(() => {
    const nextSupport = getNotifySupport()
    setSupport(nextSupport)
    setPermission(nextSupport === 'ok' ? getNotificationPermission() : 'unsupported')
    setSwitchedOff(notificationsSwitchedOff())
  }, [])
  /** Subscribes this device when permission is already granted and the person hasn't switched notifications off. Never prompts. */
  const syncPush = useCallback(async () => {
    if (!userId) return
    if (getNotifySupport() === 'ok' && getNotificationPermission() === 'granted' && !notificationsSwitchedOff()) {
      const result = await ensurePushSubscription()
      setPushState(result.state); setPushMessage(result.message ?? '')
      return
    }
    // Permission was taken away in the phone's settings, or the person switched notifications off: stop treating this device as push-enabled.
    if (pushActiveHere()) await unsubscribeThisDevice()
    setPushState('inactive')
  }, [userId])

  useEffect(() => {
    sync()
    void syncPush()
    const onFocus = () => { sync(); void syncPush() }
    window.addEventListener('focus', onFocus)
    let status: PermissionStatus | undefined
    // Keeps in step when the person changes the site permission from the browser's or phone's settings.
    try { navigator.permissions?.query({ name: 'notifications' as PermissionName }).then(s => { status = s; s.onchange = onFocus }, () => {}) } catch { /* unsupported */ }
    return () => { window.removeEventListener('focus', onFocus); if (status) status.onchange = null }
  }, [sync, syncPush])

  const loadRecent = useCallback(() => setRecent(userId ? readNotificationLog(userId) : []), [userId])
  useEffect(() => { loadRecent(); return subscribeNotificationLog(loadRecent) }, [loadRecent])

  const enabled = permission === 'granted' && !switchedOff
  /** Call from a click handler. Resolves with the resulting permission. */
  const request = useCallback(async () => {
    const result = await requestNotificationPermission() // first await: keeps the user gesture the prompt needs
    sync()
    if (result === 'granted') { const pushed = await ensurePushSubscription(); setPushState(pushed.state); setPushMessage(pushed.message ?? '') }
    return result
  }, [sync])
  /** Settings toggle: turning on asks for permission when needed; turning off just stops showing alerts (and unregisters this device from push). */
  const setEnabled = useCallback(async (on: boolean) => {
    if (!on) { setNotificationsSwitchedOff(true); sync(); await unsubscribeThisDevice(); setPushState('inactive'); return getNotificationPermission() }
    const result = getNotificationPermission() === 'granted' ? 'granted' : await requestNotificationPermission()
    if (result === 'granted') { setNotificationsSwitchedOff(false); sync(); const pushed = await ensurePushSubscription(); setPushState(pushed.state); setPushMessage(pushed.message ?? '') }
    else sync()
    return result
  }, [sync])
  const clear = useCallback(() => { if (userId) clearNotificationLog(userId) }, [userId])

  /** Sends a real push to this person's devices (or, when the server has no push set up, a local one) so they can see what a banner looks like. */
  const sendTest = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    setTesting(true)
    try {
      if (pushState === 'active') return await sendTestPush()
      const shown = await showLocalTest()
      return shown
        ? { ok: true, message: 'Test shown. Phone alerts while Circle is closed need the server’s push keys, see PUSH-NOTIFICATIONS.md.' }
        : { ok: false, message: 'The browser didn’t show the test notification.' }
    } finally { setTesting(false) }
  }, [pushState])

  const supported = support === 'ok'
  const denied = supported && permission === 'denied'
  /** The one-line status shown under the Settings switch. */
  const statusText = !supported ? 'Not available on this device yet.'
    : denied ? 'Blocked by your browser.'
    : permission === 'granted' && switchedOff ? 'Off. Turn on to get reminders and @mentions.'
    : enabled && pushState === 'active' ? 'On. Reminders and @mentions reach this device even when Circle is closed.'
    : enabled && pushState === 'unconfigured' ? 'On, but only while Circle is open (the server has no push keys yet).'
    : enabled && pushState === 'error' ? (pushMessage || 'Allowed, but this device couldn’t be registered. Try turning it off and on.')
    : enabled ? 'On.'
    : 'Reminders before events and birthdays, and when someone @mentions you.'
  /** Longer guidance, only when the person needs to do something. */
  const help = !supported ? unsupportedHelp(support) : denied ? blockedHelp() : ''
  /** Android keeps its own per-app "pop on screen" switch that a website can't change. */
  const bannerTip = enabled && pushState === 'active' && getPlatform().android
    ? 'Want alerts to drop down from the top like Messenger? In your phone’s Settings → Apps → Chrome (or Circle, if you installed it) → Notifications, set the notification category to “Alert” / “Pop on screen”.'
    : ''

  return { supported, support, permission, enabled, pushState, statusText, help, bannerTip, testing, recent, request, setEnabled, sendTest, clear }
}

/** One thing that can trigger "Starting soon" / "Happening now". Times are epoch milliseconds. */
export type NotifyItem = { key: string; title: string; body: string; startsAt: number; endsAt: number }
export const SOON_MS = 15 * 60 * 1000
const CHECK_MS = 30 * 1000

/**
 * Watches calendar items (the caller passes approved events and birthdays only): a "Starting soon" alert from 15 minutes before the
 * start, and a "Happening now" alert once it has started and is still ongoing. Each alert fires once per item, remembered in localStorage.
 * Checked every 30 s and whenever the tab becomes visible again (background tabs throttle timers).
 */
export function useEventNotifications(userId: string | null, items: NotifyItem[], enabled: boolean) {
  const itemsRef = useRef(items)
  useEffect(() => { itemsRef.current = items })

  useEffect(() => {
    if (!userId || !enabled) return
    const fire = (item: NotifyItem, phase: 'soon' | 'now', now: number) => {
      const key = `${item.key}:${item.startsAt}:${phase}`
      if (!claimOnce(userId, key)) return
      const mins = Math.max(1, Math.ceil((item.startsAt - now) / 60000))
      void notify({
        userId,
        tag: `circle-cal-${key}`,
        target: 'calendar',
        title: phase === 'soon' ? `Starting soon: ${item.title}` : `Happening now: ${item.title}`,
        body: phase === 'soon' ? `Starts in ${mins} ${mins === 1 ? 'minute' : 'minutes'}${item.body ? ` · ${item.body}` : ''}` : item.body || 'It’s on right now.',
      }).then(shown => { if (!shown) releaseClaim(userId, key) })
    }
    const check = () => {
      const now = Date.now()
      for (const item of itemsRef.current) {
        if (now >= item.startsAt - SOON_MS && now < item.startsAt) fire(item, 'soon', now)
        else if (now >= item.startsAt && now < item.endsAt) fire(item, 'now', now)
      }
    }
    check()
    const timer = setInterval(check, CHECK_MS)
    const wake = () => { if (document.visibilityState === 'visible') check() }
    document.addEventListener('visibilitychange', wake)
    window.addEventListener('focus', check)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', wake); window.removeEventListener('focus', check) }
  }, [userId, enabled])
}
