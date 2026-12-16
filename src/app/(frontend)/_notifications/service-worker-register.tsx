'use client'

import { useEffect } from 'react'
import { navigateToTarget, type NotifyTarget } from '@/lib/browser-notifications'
import { registerServiceWorker } from '@/lib/push-client'

/**
 * Registers /sw.js as soon as any page loads (so mobile browsers have the worker ready long before someone taps "Allow"),
 * and lets a tapped notification switch the open app to the right view without a reload.
 * Renders nothing.
 */
export function ServiceWorkerRegister() {
  useEffect(() => {
    void registerServiceWorker()
    if (!('serviceWorker' in navigator)) return
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; url?: string; target?: string | null } | null
      if (!data || data.type !== 'circle:navigate') return
      if (data.target === 'chat' || data.target === 'calendar') navigateToTarget(data.target as NotifyTarget)
      else if (data.url) { try { window.location.hash = new URL(data.url, window.location.origin).hash } catch { /* ignore */ } }
    }
    navigator.serviceWorker.addEventListener('message', onMessage)
    return () => navigator.serviceWorker.removeEventListener('message', onMessage)
  }, [])
  return null
}
