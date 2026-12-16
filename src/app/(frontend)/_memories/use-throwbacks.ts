'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { Memory } from '../circle-types'

/**
 * The Home page's "throwbacks": a handful of curated groups of older memories picked by the server (see lib/throwbacks.ts).
 * Read-only: this never touches the Memories feed, which stays the one place that lists everything.
 */
export type Throwbacks = {
  spotlight: { kind: 'today' | 'nearby' | 'rediscover'; date: string; memories: Memory[] } | null
  flashback: { kind: 'event' | 'album'; title: string; date?: string; memories: Memory[] } | null
  random: Memory | null
  best: { month: number; memories: Memory[] } | null
}
export type ThrowbackState = {
  data: Throwbacks | null
  loaded: boolean
  error: boolean
  shuffling: boolean
  /** Local calendar day (YYYY-MM-DD) the throwbacks were picked for. */
  today: string
  reload: () => Promise<void>
  /** Swaps the "Random Throwback" card for a different older memory. */
  shuffle: () => Promise<void>
  /** Replaces a memory everywhere it appears (e.g. after its heart count changed). */
  update: (memory: Memory) => void
  remove: (id: string) => void
}

const pad = (n: number) => String(n).padStart(2, '0')
export const localDay = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const RELOAD_MS = 5 * 60 * 1000

export function useThrowbacks(enabled: boolean): ThrowbackState {
  const [data, setData] = useState<Throwbacks | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState(false)
  const [shuffling, setShuffling] = useState(false)
  const [today, setToday] = useState(localDay)
  const seen = useRef<string[]>([])
  const shufflingRef = useRef(false)

  const reload = useCallback(async () => {
    const day = localDay()
    try {
      const res = await fetch(`/circle-api?throwbacks=1&today=${day}`)
      if (!res.ok) throw new Error('load failed')
      const next: Throwbacks = await res.json()
      setData(next); setToday(day); setError(false); setLoaded(true)
      if (next.random) seen.current = [String(next.random.id)]
    } catch {
      setError(true); setLoaded(true)
    }
  }, [])

  useEffect(() => {
    if (!enabled) return
    void reload()
    // Re-pick now and then, and right after midnight, so a tab left open on Home never shows yesterday's "on this day".
    const timer = setInterval(() => { if (document.visibilityState !== 'hidden') void reload() }, RELOAD_MS)
    return () => clearInterval(timer)
  }, [enabled, reload])

  const shuffle = useCallback(async () => {
    if (shufflingRef.current) return
    shufflingRef.current = true
    setShuffling(true)
    try {
      const res = await fetch(`/circle-api?${new URLSearchParams({ throwbacks: 'random', today: localDay(), exclude: seen.current.slice(-40).join(',') })}`)
      if (!res.ok) throw new Error('shuffle failed')
      const { memory }: { memory: Memory | null } = await res.json()
      if (memory) {
        seen.current = [...seen.current, String(memory.id)]
        setData(prev => (prev ? { ...prev, random: memory } : prev))
      }
    } catch { /* keep the current card; the button can simply be pressed again */ } finally {
      shufflingRef.current = false
      setShuffling(false)
    }
  }, [])

  const update = useCallback((memory: Memory) => {
    const swap = (list: Memory[]) => list.map(m => (String(m.id) === String(memory.id) ? memory : m))
    setData(prev => prev && {
      spotlight: prev.spotlight && { ...prev.spotlight, memories: swap(prev.spotlight.memories) },
      flashback: prev.flashback && { ...prev.flashback, memories: swap(prev.flashback.memories) },
      random: prev.random && String(prev.random.id) === String(memory.id) ? memory : prev.random,
      best: prev.best && { ...prev.best, memories: swap(prev.best.memories) },
    })
  }, [])

  const remove = useCallback((id: string) => {
    const drop = (list: Memory[]) => list.filter(m => String(m.id) !== id)
    setData(prev => prev && {
      spotlight: prev.spotlight && drop(prev.spotlight.memories).length ? { ...prev.spotlight, memories: drop(prev.spotlight.memories) } : null,
      flashback: prev.flashback && drop(prev.flashback.memories).length ? { ...prev.flashback, memories: drop(prev.flashback.memories) } : null,
      random: prev.random && String(prev.random.id) === id ? null : prev.random,
      best: prev.best && drop(prev.best.memories).length ? { ...prev.best, memories: drop(prev.best.memories) } : null,
    })
  }, [])

  return { data, loaded, error, shuffling, today, reload, shuffle, update, remove }
}
