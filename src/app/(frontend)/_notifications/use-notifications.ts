'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  claimOnce, clearNotificationLog, getNotificationPermission, notificationsSwitchedOff, notify, readNotificationLog, releaseClaim,
  requestNotificationPermission, setNotificationsSwitchedOff, subscribeNotificationLog, type NotificationEntry, type NotifyPermission,
} from '@/lib/browser-notifications'

/**
 * Permission + on/off state for the bell and Settings. Reading the permission never prompts; only `request()` does,
 * and it must be called from a click handler.
 */
export function useBrowserNotifications(userId: string | null) {
  const [permission, setPermission] = useState<NotifyPermission>('default')
  const [switchedOff, setSwitchedOff] = useState(false)
  const [recent, setRecent] = useState<NotificationEntry[]>([])

  const sync = useCallback(() => { setPermission(getNotificationPermission()); setSwitchedOff(notificationsSwitchedOff()) }, [])
  useEffect(() => {
    sync()
    window.addEventListener('focus', sync)
    let status: PermissionStatus | undefined
    // Keeps in step when the person changes the site permission from the browser's address bar.
    try { navigator.permissions?.query({ name: 'notifications' as PermissionName }).then(s => { status = s; s.onchange = sync }, () => {}) } catch { /* unsupported */ }
    return () => { window.removeEventListener('focus', sync); if (status) status.onchange = null }
  }, [sync])

  const loadRecent = useCallback(() => setRecent(userId ? readNotificationLog(userId) : []), [userId])
  useEffect(() => { loadRecent(); return subscribeNotificationLog(loadRecent) }, [loadRecent])

  const enabled = permission === 'granted' && !switchedOff
  /** Call from a click handler. Resolves with the resulting permission. */
  const request = useCallback(async () => { const result = await requestNotificationPermission(); sync(); return result }, [sync])
  /** Settings toggle: turning on asks for permission when needed; turning off just stops showing alerts. */
  const setEnabled = useCallback(async (on: boolean) => {
    if (!on) { setNotificationsSwitchedOff(true); sync(); return getNotificationPermission() }
    const result = getNotificationPermission() === 'granted' ? 'granted' : await requestNotificationPermission()
    if (result === 'granted') setNotificationsSwitchedOff(false)
    sync()
    return result
  }, [sync])
  const clear = useCallback(() => { if (userId) clearNotificationLog(userId) }, [userId])

  return { supported: permission !== 'unsupported', permission, enabled, recent, request, setEnabled, clear }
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
      const shown = notify({
        userId,
        tag: `circle-cal-${key}`,
        target: 'calendar',
        title: phase === 'soon' ? `Starting soon: ${item.title}` : `Happening now: ${item.title}`,
        body: phase === 'soon' ? `Starts in ${mins} ${mins === 1 ? 'minute' : 'minutes'}${item.body ? ` · ${item.body}` : ''}` : item.body || 'It’s on right now.',
      })
      if (!shown) releaseClaim(userId, key)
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
