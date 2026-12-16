'use client'

import { useState } from 'react'
import type { useBrowserNotifications } from './use-notifications'

type Bn = ReturnType<typeof useBrowserNotifications>

/**
 * The "Browser notifications" row in Settings. Handles every permission state in plain words:
 * unsupported (e.g. iPhone Safari tab → "add to Home Screen"), denied (how to unblock it on this phone), default (tap to allow),
 * granted (on/off switch, test button, Android banner tip).
 */
export function NotificationSettings({ bn, setNotice }: { bn: Bn; setNotice: (message: string) => void }) {
  const [asking, setAsking] = useState(false)
  const [testMessage, setTestMessage] = useState('')
  const blocked = bn.supported && bn.permission === 'denied'
  const needsAllow = bn.supported && bn.permission === 'default'

  async function toggle() {
    if (asking) return
    setAsking(true); setTestMessage('')
    try {
      const result = await bn.setEnabled(!bn.enabled)
      if (result === 'denied') setNotice('Notifications are blocked. See the steps under the switch to allow them.')
      else if (result === 'granted' && !bn.enabled) setNotice('Notifications are on. We’ll remind you before events and when you’re @mentioned.')
    } finally { setAsking(false) }
  }
  async function test() {
    setTestMessage('')
    const result = await bn.sendTest()
    setTestMessage(result.message)
  }

  return (
    <div className="mb-5 rounded-xl bg-[#f5f7f0] dark:bg-[#2C2926] p-4">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p id="bn-label" className="text-sm font-semibold">Browser notifications</p>
          <p className="mt-0.5 text-xs text-[#727b69] dark:text-[#A8A29E]">{bn.statusText}</p>
        </div>
        {needsAllow
          ? <button type="button" onClick={toggle} disabled={asking} className="min-h-11 shrink-0 rounded-full bg-[#d9715c] px-4 text-sm font-semibold text-white disabled:opacity-60">{asking ? 'Asking…' : 'Allow'}</button>
          : <button type="button" role="switch" aria-checked={bn.enabled} aria-labelledby="bn-label" disabled={!bn.supported || blocked || asking} onClick={toggle} className={`relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-40 ${bn.enabled ? 'bg-[#6c8656]' : 'bg-[#cfd4c6] dark:bg-[#4D4843]'}`}><span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white dark:bg-[#221F1D] shadow transition-all ${bn.enabled ? 'left-[22px]' : 'left-0.5'}`} /></button>}
      </div>
      {bn.help && <p role="note" className="mt-3 rounded-lg bg-white dark:bg-[#221F1D] p-3 text-xs leading-relaxed text-[#5f6a55] dark:text-[#BBB6B1]">{bn.help}</p>}
      {bn.enabled && (
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
          <button type="button" onClick={test} disabled={bn.testing} className="min-h-11 text-sm font-semibold text-[#a54432] dark:text-[#CC8C80] underline disabled:opacity-60">{bn.testing ? 'Sending…' : 'Send a test notification'}</button>
          {testMessage && <span role="status" className="text-xs text-[#5f6a55] dark:text-[#BBB6B1]">{testMessage}</span>}
        </div>
      )}
      {bn.bannerTip && <p className="mt-2 text-xs leading-relaxed text-[#727b69] dark:text-[#A8A29E]">{bn.bannerTip}</p>}
    </div>
  )
}
