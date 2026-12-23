'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import type { NotificationEntry, NotifyTarget } from '@/lib/browser-notifications'

export type PanelRow = { id: string; text: string; onClick: () => void; tone?: 'mention' | 'default' }

const ago = (at: number) => {
  const mins = Math.round((Date.now() - at) / 60000)
  if (mins < 1) return 'Just now'
  if (mins < 60) return `${mins} min ago`
  const hours = Math.round(mins / 60)
  if (hours < 24) return `${hours} h ago`
  return new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

/** Dropdown under the bell: things that need attention now, then the browser notifications that were sent recently. */
export function NotificationPanel({ rows, recent, onOpen, onClear, onClose, footer }: {
  rows: PanelRow[]; recent: NotificationEntry[]; onOpen: (target: NotifyTarget) => void; onClear: () => void; onClose: () => void; footer?: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const onDown = (e: MouseEvent | TouchEvent) => {
      const el = ref.current
      // The bell button sits in the same wrapper and handles its own toggle.
      if (el && !el.parentElement?.contains(e.target as Node)) onClose()
    }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('touchstart', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('touchstart', onDown); document.removeEventListener('keydown', onKey) }
  }, [onClose])

  return (
    <div ref={ref} role="dialog" aria-label="Notifications" className="fixed inset-x-4 top-24 z-40 max-h-[calc(100dvh-7rem)] overflow-y-auto sm:absolute sm:inset-x-auto sm:right-0 sm:top-14 sm:w-[22rem] rounded-2xl border border-[#e2e6d9] dark:border-[#2E2A27] bg-white dark:bg-[#221F1D] p-3 shadow-xl">
      <div className="mb-2 flex items-center justify-between px-2"><h2 className="font-heading text-sm font-bold">Notifications</h2>{recent.length > 0 && <button type="button" onClick={onClear} className="min-h-8 text-xs text-[#727b69] dark:text-[#A8A29E] underline">Clear</button>}</div>
      {rows.length > 0 && <ul className="mb-2 space-y-1">{rows.map(r => <li key={r.id}><button type="button" onClick={r.onClick} className={`min-h-11 w-full rounded-xl px-3 text-left text-sm font-medium ${r.tone === 'mention' ? 'bg-[#fdf3d8] dark:bg-[#463A1A] text-[#6b4a05] dark:text-[#F9F0DE]' : 'bg-[#f5f7f0] dark:bg-[#2C2926] text-[#3f4a37] dark:text-[#E2E0DE]'}`}>{r.text}</button></li>)}</ul>}
      {recent.length > 0
        ? <ul className="max-h-80 space-y-1 overflow-y-auto">{recent.map(n => <li key={n.id}><button type="button" onClick={() => onOpen(n.target)} className="w-full rounded-xl px-3 py-2 text-left hover:bg-[#f5f7f0] dark:hover:bg-[#2C2926]"><span className="flex items-baseline justify-between gap-3"><span className="truncate text-sm font-semibold">{n.title}</span><span className="shrink-0 text-xs text-[#7b846f] dark:text-[#A8A29E]">{ago(n.at)}</span></span><span className="line-clamp-2 text-xs text-[#646b60] dark:text-[#B4AEA8]">{n.body}</span></button></li>)}</ul>
        : <p className="rounded-xl bg-[#f5f7f0] dark:bg-[#2C2926] px-3 py-4 text-sm text-[#5f6a55] dark:text-[#BBB6B1]">{rows.length ? 'No recent alerts.' : 'You’re all caught up. Event reminders and @mentions will show up here.'}</p>}
      {footer && <div className="mt-2 border-t border-[#eef0e9] dark:border-[#2E2A27] px-2 pt-2">{footer}</div>}
    </div>
  )
}
